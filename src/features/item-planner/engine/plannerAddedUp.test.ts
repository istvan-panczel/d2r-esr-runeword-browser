import { readFileSync } from 'fs';
import { resolve } from 'path';
import { describe, expect, it } from 'vitest';
import type { CraftAnnotation } from '@/features/builds/buildData';
import { craftLookups } from '@/features/builds/utils/crafts';
import type {
  AffixesBundle,
  BasesBundle,
  CraftingBundle,
  EnhanceBundle,
  ItemTextBundle,
  MaterialsBundle,
  StashBundle,
  TxtRunewordsBundle,
  TypesBundle,
} from '@/features/game-data/engine/schema';
import type { PlannedAffix, PlannedItem } from '../model/plannedItem';
import { plannedToStashItem, renderPlannedItem, storedStats, type PlannerTextData } from './plannerItemText';
import { affixSignature } from './plannerStats';

// The committed bundles (ESR 3.4): the owner's example sword, added up.
// PINNED to ESR 3.4's numbers: the affix rows p62 (Bloodlust, +301 to 400% Enhanced Damage; the +500% Bloodlust p61 of
// 3.3.04, with Deadly Strike and Crushing Blow, is no longer spawnable: 3.4 patch note "Removed the Bloodlust stat …")
// and s27 (of Impaling), the Dimensional Blade's 15 to 37 damage, the corruption / anointment / forging / D-stoning
// values. When a test here fails after an ESR update: check `pick` still finds those affixes (a moved id throws with
// its id; look the names up in affixes.json and change the ids), then open /item-planner with the same item and
// enhancements, compare the page with the failing numbers and, when the page is right (the data changed, not the
// code), re-pin them here. Each pinned expect names what it reads in its message.
const json = <T>(file: string) => JSON.parse(readFileSync(resolve(__dirname, '../../../../public/game-data', file), 'utf8')) as T;
const enhance = json<EnhanceBundle>('enhance.json');
const bases = json<BasesBundle>('bases.json').bases;
const types = json<TypesBundle>('types.json').types;
const stash = json<StashBundle>('stash.json');
const DATA: PlannerTextData = {
  bases,
  affixes: json<AffixesBundle>('affixes.json').affixes,
  types,
  itemText: json<ItemTextBundle>('itemtext.json'),
  materials: json<MaterialsBundle>('materials.json').items,
  runewords: json<TxtRunewordsBundle>('runewords.json').runewords,
  craftLookups: craftLookups(json<CraftingBundle>('crafting.json'), enhance, bases),
  typeByCode: new Map(types.map((type) => [type.code, type])),
  statSave: stash.stats,
};

const pick = (kind: 'p' | 's', id: number): PlannedAffix => {
  const affix = DATA.affixes.find((entry) => entry.kind === kind && entry.id === id);
  if (affix === undefined) throw new Error(`${kind}${String(id)}`);
  return { k: kind, id, name: affix.name, sig: affixSignature(affix, DATA.affixes), rolls: affix.mods.map((mod) => mod.max) };
};
const furyRoll = enhance.anointmentOutcomes.find((outcome) => outcome.pool === 'swor' && outcome.label === 'of Fury')?.roll ?? 0;

/** "Bloodlust Dimensional Blade of Impaling": +400% Enhanced Damage (the row's best roll), −100% Target Defense */
const SWORD: PlannedItem = { v: 1, base: '9cr', q: 'magic', ilvl: 99, affixes: [pick('p', 62), pick('s', 27)] };
const ENHANCED: PlannedItem = {
  ...SWORD,
  crafts: [
    { kind: 'corruption', slot: 'weapon', roll: 1, rolls: [175] },
    { kind: 'anointment', itemType: 'swor', roll: furyRoll },
    { kind: 'forge', forge: 'rune', key: 'r09' },
    { kind: 'dstone', material: 'hh2', uses: 6 },
    { kind: 'dstone', material: 'hly', uses: 9 },
    { kind: 'meld', material: 'skb', uses: 1 },
  ],
};
const withCrafts = (crafts: CraftAnnotation[]): PlannedItem => ({ ...SWORD, crafts });

describe('storedStats', () => {
  const save: PlannerTextData['statSave'] = stash.stats;

  it('stores one entry per stat and param, summed and sorted', () => {
    expect(
      storedStats(
        [
          { id: 18, param: 0, value: 10 },
          { id: 17, param: 0, value: 10 },
          { id: 17, param: 0, value: 5 },
          { id: 107, param: 9, value: 1 },
          { id: 107, param: 3, value: 2 },
        ],
        save
      )
    ).toEqual({
      stats: [
        { id: 17, param: 0, value: 15 },
        { id: 18, param: 0, value: 10 },
        { id: 107, param: 3, value: 2 },
        { id: 107, param: 9, value: 1 },
      ],
      hits: [],
    });
  });

  it('holds Enhanced Damage within its save bits (9 bits, add 11: −11 to 500)', () => {
    expect(save?.[17]).toEqual([9, 11, 0]);
    const { stats, hits } = storedStats(
      [
        { id: 17, param: 0, value: 747 },
        { id: 18, param: 0, value: -40 },
      ],
      save
    );
    expect(stats).toEqual([
      { id: 17, param: 0, value: 500 },
      { id: 18, param: 0, value: -11 },
    ]);
    expect(hits).toEqual([
      { id: 17, param: 0, sum: 747, stored: 500 },
      { id: 18, param: 0, sum: -40, stored: -11 },
    ]);
    // Enhanced Defense has the same 9 bits and add 11
    expect(save?.[16]).toEqual([9, 11, 0]);
    expect(storedStats([{ id: 16, param: 0, value: 600 }], save).stats).toEqual([{ id: 16, param: 0, value: 500 }]);
  });

  it('applies no limit to a stat the save data does not list', () => {
    expect(storedStats([{ id: 17, param: 0, value: 747 }], [])).toEqual({ stats: [{ id: 17, param: 0, value: 747 }], hits: [] });
  });
});

describe("the owner's sword, added up (renderPlannedItem)", () => {
  it('shows the affixes alone without enhancements: 75 to 185 at +400%', () => {
    const view = renderPlannedItem(SWORD, DATA);
    expect(view.name, 'p62 / s27 are no longer Bloodlust / of Impaling: re-pick the affix ids').toBe(
      'Bloodlust Dimensional Blade of Impaling'
    );
    // 15 to 37 × (100 + 400) / 100
    expect(view.base[0], "the base's damage or Bloodlust's Enhanced Damage changed: re-pin from the planner").toBe(
      'One-Hand Damage: 75 to 185'
    );
    expect(view.storage).toEqual([]);
    expect(view.enhancements).toEqual([]);
    expect(view.addedUp.lines).toEqual(view.stats);
    expect(view.addedUp.sources).toEqual([]);
  });

  it('stores Enhanced Damage at 500% (the affix + corruption + Forging Hammer sum to 647%) and says so', () => {
    const view = renderPlannedItem(ENHANCED, DATA);
    expect(plannedToStashItem(ENHANCED, DATA).stats.filter((stat) => stat.id === 17 || stat.id === 18)).toEqual([
      { id: 17, param: 0, value: 500 },
      { id: 18, param: 0, value: 500 },
    ]);
    // 400 (Bloodlust) + 175 (the corruption's roll) + 72 (Forging Hammer ×6, 12 each) = 647
    expect(view.storage, 'the corruption (roll 1) or Forging Hammer ED changed, or the ED save bits: re-pin the sum').toEqual([
      'Own stats: +500% Enhanced Damage, the most an item can store (the sum is +647% Enhanced Damage).',
    ]);
    // the damage is 90 to 222 (15 to 37 at the stored +500%) and gains the Perfect Skull's +2 minimum damage
    expect(view.base[0]).toBe('One-Hand Damage: 92 to 222');
    // the highest of the base's 25 and the affixes' 60 (Bloodlust) and 78 (of Impaling), + 12 + 18 + 2 = 110: at most 99
    expect(view.requiredLevel, 'the affixes or D-stoning level requirements changed: re-pin from the planner').toBe(99);
    expect(view.base).toContain('Required Level: 99');
    expect(renderPlannedItem(withCrafts([{ kind: 'dstone', material: 'hh2', uses: 3 }]), DATA).requiredLevel).toBe(84);
    expect(renderPlannedItem(SWORD, DATA).requiredLevel).toBe(78);
    expect(view.notes).toEqual([]);
  });

  it('gives the final numbers below the limit: the corruption roll moves the damage', () => {
    // Bloodlust (+301 to 400% Enhanced Damage) at its lowest roll, 301
    const lowAffix: PlannedItem = { ...SWORD, affixes: [{ ...pick('p', 62), rolls: [301] }, pick('s', 27)] };
    const at = (roll: number) =>
      renderPlannedItem({ ...lowAffix, crafts: [{ kind: 'corruption', slot: 'weapon', roll: 1, rolls: [roll] }] }, DATA);
    // 15-37 × (100 + 301 + roll) / 100
    expect(at(150).base[0]).toBe(`One-Hand Damage: ${String(Math.floor((15 * 551) / 100))} to ${String(Math.floor((37 * 551) / 100))}`);
    expect(at(199).base[0]).toBe(`One-Hand Damage: ${String(Math.floor((15 * 600) / 100))} to ${String(Math.floor((37 * 600) / 100))}`);
    expect(at(150).storage).toEqual([]);
    expect(at(150).stats).toEqual(['+301% Enhanced Damage', '-100% Target Defense']);
    expect(at(150).addedUp.lines[0]).toBe('+451% Enhanced Damage');
  });

  it('lists each enhancement on its own (By source) and everything in one list (Added up)', () => {
    const view = renderPlannedItem(ENHANCED, DATA);
    expect(view.stats).toEqual(['+400% Enhanced Damage', '-100% Target Defense']);
    expect(view.enhancements.map((entry) => [entry.kind, entry.name, entry.lines])).toEqual([
      ['corruption', 'Corruption', ['+175% Enhanced Damage']],
      ['anointment', 'Anointment of Fury', ['25% Chance to Cast Level 60 Fury on Melee Attack']],
      ['forge', 'Rune Forging: Ri Rune', ['Adds 1-125 Lightning Damage to Attacks']],
      ['dstone', 'Forging Hammer ×6', ['+72% Enhanced Damage', '+12 Level Required']],
      ['dstone', 'Holy Symbol ×9', ['+108% Damage to Demons', '+108% Damage to Undead', '+18 Level Required']],
      [
        'meld',
        'Perfect Skull ×1',
        [
          '+2 to Minimum Damage to Attacks',
          '+1% Physical Damage Leeched as Mana',
          '+1% Physical Damage Leeched as Life',
          '+2 Level Required',
        ],
      ],
    ]);
    expect(view.enhancements[3]?.title).toBe('D-stoning · Forging Hammer ×6');
    expect(view.addedUp.sources).toEqual([
      'Corruption',
      'Anointment of Fury',
      'Rune Forging: Ri Rune',
      'Forging Hammer ×6',
      'Holy Symbol ×9',
      'Perfect Skull ×1',
    ]);
    expect(view.addedUp.lines).toContain('+500% Enhanced Damage');
    expect(view.addedUp.lines).toContain('+32 Level Required');
    expect(view.addedUp.lines.filter((line) => line.includes('Enhanced Damage'))).toEqual(['+500% Enhanced Damage']);
    expect(view.addedUp.notAdded).toEqual([]);
    expect(JSON.parse(JSON.stringify(view))).toEqual(view);
  });

  it('names the runeword and the socket fillers among the sources and adds their stats in', () => {
    const view = renderPlannedItem({ ...SWORD, sockets: 3, socketed: ['r01', 'r01'] }, DATA);
    const rune = view.socketed[0]?.name ?? '';
    expect(view.addedUp.sources).toEqual([`${rune} ×2`]);
    expect(view.addedUp.lines.length).toBeGreaterThanOrEqual(view.stats.length);
  });

  it("holds only the item's own list at the limit: socket fillers are their own items and still add to the line", () => {
    const view = renderPlannedItem(
      {
        ...SWORD,
        affixes: [pick('p', 62)],
        sockets: 2,
        socketed: ['r01', 'r01'],
        crafts: [{ kind: 'corruption', slot: 'weapon', roll: 1 }],
      },
      DATA
    );
    // 400 (Bloodlust) + 200 (the corruption's best roll: absent rolls are the data's max)
    expect(view.storage).toEqual(['Own stats: +500% Enhanced Damage, the most an item can store (the sum is +600% Enhanced Damage).']);
    // I Rune: +15% Enhanced Damage each in a weapon
    expect(view.addedUp.lines[0]).toBe('+530% Enhanced Damage');
  });

  it('collects what the enhancements do not add, with the source', () => {
    const view = renderPlannedItem(
      withCrafts([
        {
          kind: 'anointment',
          itemType: 'swor',
          roll: enhance.anointmentOutcomes.find((o) => o.pool === 'swor' && o.label === 'Sockets')?.roll ?? 0,
        },
        { kind: 'meld', material: 'grb', uses: 25 },
      ]),
      DATA
    );
    expect(view.addedUp.text).toEqual(['Socketed (3)']);
    expect(view.addedUp.notAdded).toEqual([
      'Anointment (Sockets): Socketed (3): not added to the numbers.',
      'Perfect Ruby ×25: Only 20 of the 25 uses add anything: after that no cube recipe applies to this item.',
    ]);
    expect(view.enhancements[1]?.notAdded).toEqual([
      'Only 20 of the 25 uses add anything: after that no cube recipe applies to this item.',
    ]);
  });

  it('says so when the enhancement data is not loaded', () => {
    const { craftLookups: _lookups, ...withoutLookups } = DATA;
    const view = renderPlannedItem(ENHANCED, withoutLookups);
    expect(view.notes).toEqual(['The enhancement data is not loaded here: the enhancements are not included in these numbers.']);
    // the affixes alone: 15 to 37 at +400%
    expect(view.base[0]).toBe('One-Hand Damage: 75 to 185');
    expect(view.enhancements).toEqual([]);
  });
});

describe('modified base lines with enhancements', () => {
  it('marks the damage line when its Enhanced Damage comes only from an enhancement', () => {
    const plain: PlannedItem = { ...SWORD, affixes: [] };
    expect(renderPlannedItem(plain, DATA).baseModified).toEqual([]);
    const corrupted = renderPlannedItem({ ...plain, crafts: [{ kind: 'corruption', slot: 'weapon', roll: 1, rolls: [175] }] }, DATA);
    expect(corrupted.base[corrupted.baseModified[0] ?? -1]).toMatch(/Damage: /);
    expect(corrupted.baseModified).toHaveLength(1);
  });
});
