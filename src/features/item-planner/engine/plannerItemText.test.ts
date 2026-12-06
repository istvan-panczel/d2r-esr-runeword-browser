import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { craftLookups } from '@/features/builds/utils/crafts';
import type {
  AffixesBundle,
  BasesBundle,
  CraftingBundle,
  EnhanceBundle,
  ItemTextBundle,
  MaterialsBundle,
  StashBundle,
  TypesBundle,
} from '@/features/game-data/engine/schema';
import { modRollLines, plannedToStashItem, renderPlannedItem, type PlannerTextData } from './plannerItemText';
import {
  A_LIFE,
  item,
  P_CLASS,
  P_COLD,
  P_DEF,
  P_DIABLO,
  P_ED,
  P_SOCKET,
  pickAt,
  S_COLD,
  S_PROC,
  S_RANDOM,
  S_REVERSED,
  S_STR,
  TEXT_DATA,
} from './plannerText.mock';

const render = (extra: Parameters<typeof item>[0]) => renderPlannedItem(item(extra), TEXT_DATA);

describe('plannedToStashItem', () => {
  it('stores the affix ids as a save does (id + 1), three slots on a rare, one on a magic item', () => {
    const stash = plannedToStashItem(item({ affixes: [pickAt(P_ED, [50]), pickAt(S_STR, [7]), pickAt(A_LIFE, [15])] }), TEXT_DATA);
    expect(stash).toMatchObject({ code: 'bld', quality: 'rare', level: 99, prefixIds: [1, 0, 0], suffixIds: [2, 0, 0], autoAffixId: 1 });
    expect(stash).toMatchObject({
      ethereal: false,
      defense: null,
      maxDurability: null,
      durability: null,
      sockets: null,
      width: 1,
      height: 3,
    });
    const magic = plannedToStashItem(item({ q: 'magic', ilvl: 40, affixes: [pickAt(S_STR, [7])] }), TEXT_DATA);
    expect(magic).toMatchObject({ quality: 'magic', level: 40, prefixIds: [0], suffixIds: [2], autoAffixId: null });
  });

  it('uses the chosen base defence, × 1.5 floored when ethereal', () => {
    expect(plannedToStashItem(item({ base: 'plt', def: 111 }), TEXT_DATA).defense).toBe(111);
    expect(plannedToStashItem(item({ base: 'plt', def: 111, eth: true }), TEXT_DATA).defense).toBe(166);
    expect(plannedToStashItem(item({ base: 'plt' }), TEXT_DATA).defense).toBe(120);
  });

  it("sets the base defence to the base's maximum + 1 with Enhanced Defense", () => {
    const stash = plannedToStashItem(item({ base: 'plt', def: 105, affixes: [pickAt(P_DEF, [25, 5])] }), TEXT_DATA);
    expect(stash.defense).toBe(121);
    expect(plannedToStashItem(item({ base: 'plt', def: 105, eth: true, affixes: [pickAt(P_DEF, [25, 5])] }), TEXT_DATA).defense).toBe(181);
  });

  it('lets a Socketed affix decide the sockets and keeps the fillers that fit as compact children', () => {
    const stash = plannedToStashItem(item({ q: 'magic', sockets: 1, socketed: ['r01'], affixes: [pickAt(P_SOCKET, [9])] }), TEXT_DATA);
    expect(stash.sockets).toBe(3);
    expect(stash.socketed.map((child) => [child.code, child.compact])).toEqual([['r01', true]]);
  });

  it("makes the item ethereal with Diablo's", () => {
    expect(plannedToStashItem(item({ affixes: [pickAt(P_DIABLO)] }), TEXT_DATA).ethereal).toBe(true);
  });
});

describe('renderPlannedItem', () => {
  it('names a magic item prefix + base + suffix, a rare by its own name or the base', () => {
    expect(render({ q: 'magic', affixes: [pickAt(S_STR, [7]), pickAt(P_ED, [50])] }).name).toBe('Sharp Blade of Might');
    expect(render({ q: 'magic', affixes: [pickAt(S_STR, [7])] }).name).toBe('Blade of Might');
    expect(render({ name: 'Grim Edge', affixes: [pickAt(P_ED, [50])] }).name).toBe('Grim Edge');
    expect(render({ affixes: [pickAt(P_ED, [50])] })).toMatchObject({ name: 'Blade', baseName: 'Blade', quality: 'rare' });
  });

  it('writes the base lines and stat lines through the stash engine', () => {
    const view = render({ affixes: [pickAt(P_ED, [50]), pickAt(S_STR, [7])] });
    expect(view.base).toEqual(['One-Hand Damage: 15 to 30', 'Required Strength: 50', 'Required Level: 30']);
    expect(view.stats).toEqual(['+50% Enhanced Damage', '+7 to Strength']);
    expect(view.requiredLevel).toBe(30);
    expect(view).toMatchObject({ textMods: [], socketed: [], outdated: [], notes: [], sockets: 0, baseDefense: null });
  });

  it('applies ethereal to damage (× 1.5) and requirements (−10)', () => {
    const view = render({ eth: true, affixes: [pickAt(P_ED, [50])] });
    expect(view.base).toEqual([
      'One-Hand Damage: 22 to 45',
      'Required Strength: 40',
      'Required Level: 12',
      'Ethereal (Cannot be Repaired)',
    ]);
    expect(view.ethereal).toBe(true);
  });

  it('applies Enhanced Defense and flat defense to the max + 1 base defence, ethereal or not', () => {
    const plain = render({ base: 'plt', def: 105, affixes: [pickAt(P_DEF, [25, 5])] });
    expect(plain.base).toEqual(['Defense: 156', 'Required Strength: 60', 'Required Level: 10']);
    expect(plain).toMatchObject({ baseDefense: 121, defenseFromEnhanced: true });
    const eth = render({ base: 'plt', def: 105, eth: true, affixes: [pickAt(P_DEF, [25, 5])] });
    expect(eth.base[0]).toBe('Defense: 231');
    expect(render({ base: 'plt', def: 105 })).toMatchObject({ baseDefense: 105, defenseFromEnhanced: false });
  });

  it('marks the base lines whose number the stats changed: damage and defence, not ethereal alone or requirements', () => {
    expect(render({ affixes: [pickAt(P_ED, [50]), pickAt(S_STR, [7])] }).baseModified).toEqual([0]);
    expect(render({ affixes: [pickAt(S_STR, [7])] }).baseModified).toEqual([]);
    expect(render({ eth: true }).baseModified).toEqual([]);
    expect(render({ base: 'plt', def: 105, affixes: [pickAt(P_DEF, [25, 5])] }).baseModified).toEqual([0]);
    expect(render({ base: 'plt', def: 105, eth: true }).baseModified).toEqual([]);
  });

  it("shows Diablo's as ethereal + Indestructible without repeating the ethereal text", () => {
    const view = render({ affixes: [pickAt(P_DIABLO)] });
    expect(view.base).toEqual(['One-Hand Damage: 15 to 30', 'Required Strength: 40', 'Required Level: 5', 'Ethereal (Cannot be Repaired)']);
    expect(view.stats).toEqual(['Indestructible']);
    expect(view.textMods).toEqual([]);
  });

  it('lists a Socketed affix as the socket count and its fillers with their lines and names', () => {
    const view = render({ q: 'magic', socketed: ['r01', 'r01'], sockets: 3, affixes: [pickAt(P_SOCKET)] });
    expect(view.sockets).toBe(3);
    expect(view.base).toContain('Socketed (3)');
    expect(view.base).toContain('One-Hand Damage: 13 to 26');
    expect(view.base).toContain('Required Level: 11');
    expect(view.textMods).toEqual([]);
    const el = { kind: 'filler', code: 'r01', name: 'El Rune', lines: ['+15% Enhanced Damage'], jewel: null, problems: [] };
    expect(view.socketed).toEqual([
      { index: 0, ...el },
      { index: 1, ...el },
    ]);
    expect(view.socketSlots).toEqual([...view.socketed, { index: 2, kind: 'empty' }]);
    expect(render({ base: 'plt', sockets: 1, socketed: ['zzz'] }).notes).toContain('No stats are known for the socket filler "zzz".');
    // armour takes the filler's shield column (gem apply type 2)
    expect(render({ base: 'plt', sockets: 2, socketed: ['r01'] }).socketed[0]?.lines).toEqual(['+30 Defense']);
  });

  it('lists the text of a random skill mod', () => {
    expect(render({ affixes: [pickAt(S_RANDOM)] }).textMods).toEqual(['+3 to a random Necromancer Skill']);
  });

  it('leaves an outdated affix out of the numbers and lists it', () => {
    const view = render({ affixes: [{ k: 's', id: 50, name: 'of Old', sig: '1:x', rolls: [3] }, pickAt(S_STR, [6])] });
    expect(view.outdated).toEqual(['of Old']);
    expect(view.stats).toEqual(['+6 to Strength']);
  });

  it('merges cold damage from two affixes into one line (affixes.json writes it without the length param, like a save)', () => {
    expect(render({ affixes: [pickAt(P_COLD), pickAt(S_COLD)] }).stats).toEqual(['Adds 5-9 Cold Damage to Attacks']);
  });

  it('writes the Poison Enhanced Arrow proc (skill 1581, a param above 16 bits)', () => {
    expect(render({ affixes: [pickAt(S_PROC)] }).stats).toEqual(['5% Chance to Cast Level 5 Poison Enhanced Arrow on Striking']);
  });

  it('notes what it leaves out: staffmods, class required level, quiver quantity, enhancements without their data', () => {
    expect(render({ base: 'wnd' }).notes).toEqual(['Random Necromancer skills that this base can add are not included.']);
    expect(render({ affixes: [pickAt(P_CLASS)] }).notes).toEqual([
      'Necro: the different required level for Necromancer characters is not shown.',
    ]);
    expect(render({ base: 'aq2' }).notes).toEqual(["The quiver's quantity is not shown."]);
    expect(render({ crafts: [{ kind: 'meld', material: 'x', uses: 1 }] }).notes).toEqual([
      'The enhancement data is not loaded here: the enhancements are not included in these numbers.',
    ]);
  });

  it.each(['constructor', '__proto__', 'toString'])(
    'does not crash on the crafted code %s as a filler or a base (flags it instead)',
    (code) => {
      const filler = render({ sockets: 2, socketed: ['r01', code] });
      expect(filler.socketed.map((child) => child.lines)).toEqual([expect.any(Array), []]);
      expect(filler.notes).toContain(`No stats are known for the socket filler "${code}".`);
      const base = renderPlannedItem({ ...item({ sockets: 1, socketed: [code] }), base: code }, TEXT_DATA);
      expect(base.baseName).toBe(code);
      expect(base.base).toEqual(['Socketed (1)']);
    }
  );

  it('is plain serialisable data', () => {
    const view = render({ affixes: [pickAt(P_ED, [50]), pickAt(S_REVERSED, [-30])] });
    expect(JSON.parse(JSON.stringify(view))).toEqual(view);
  });
});

describe('with the real game data', () => {
  const read = <T>(file: string) => JSON.parse(readFileSync(resolve(process.cwd(), 'public/game-data', file), 'utf8')) as T;
  const data: PlannerTextData = {
    bases: read<BasesBundle>('bases.json').bases,
    affixes: read<AffixesBundle>('affixes.json').affixes,
    types: read<TypesBundle>('types.json').types,
    itemText: read<ItemTextBundle>('itemtext.json'),
    materials: read<MaterialsBundle>('materials.json').items,
    statSave: read<StashBundle>('stash.json').stats,
  };
  const real = (k: 'p' | 's' | 'a', id: number) => {
    const found = data.affixes.find((affix) => affix.kind === k && affix.id === id);
    if (found === undefined) throw new Error(`no affix ${k}${String(id)}`);
    return found;
  };

  it('writes the Poison Enhanced Arrow proc of "of Arrows" on a quiver', () => {
    const view = renderPlannedItem({ v: 1, base: 'aq2', q: 'magic', ilvl: 99, affixes: [pickAt(real('s', 164))] }, data);
    expect(view.stats).toEqual(['5% Chance to Cast Level 5 Poison Enhanced Arrow on Striking']);
    expect(view.name).toBe('Arrows of Arrows');
  });

  it('merges two affixes’ cold damage, and two poison affixes, into one line each', () => {
    const cold = renderPlannedItem(
      { v: 1, base: 'lsd', q: 'rare', ilvl: 99, affixes: [pickAt(real('p', 571)), pickAt(real('s', 200))] },
      data
    );
    expect(cold.stats.filter((line) => line.includes('Cold Damage'))).toEqual(['Adds 216-290 Cold Damage to Attacks']);
    const poison = renderPlannedItem(
      { v: 1, base: 'lsd', q: 'rare', ilvl: 99, affixes: [pickAt(real('p', 542)), pickAt(real('p', 544))] },
      data
    );
    expect(poison.stats.filter((line) => line.includes('Poison Damage'))).toHaveLength(1);
  });

  it("renders Diablo's (p886) as an ethereal, indestructible item", () => {
    const view = renderPlannedItem({ v: 1, base: 'lsd', q: 'magic', ilvl: 99, affixes: [pickAt(real('p', 886))] }, data);
    expect(view.ethereal).toBe(true);
    expect(view.base).toContain('Ethereal (Cannot be Repaired)');
    expect(view.stats).toContain('Indestructible');
    expect(view.name).toBe("Diablo's Long Sword");
  });

  it('writes one mod at a roll for the roll rows, the text of a mod without saved stats', () => {
    const sturdy = real('p', 0);
    expect(modRollLines(sturdy.mods[0], 14, data.itemText)).toEqual(['+14% Enhanced Defense']);
    // clamped to the mod's range
    expect(modRollLines(sturdy.mods[0], 500, data.itemText)).toEqual(['+20% Enhanced Defense']);
    const socketed = data.affixes.find((affix) => affix.kind === 'p' && affix.mods.some((mod) => mod.prop === 'sock'));
    const sock = socketed?.mods.find((mod) => mod.prop === 'sock');
    if (sock === undefined) throw new Error('no Socketed affix');
    expect(modRollLines(sock, undefined, data.itemText)).toEqual([sock.text]);
  });

  it('adds a quiver corruption to a quiver; a shield corruption or a forging on it adds nothing and says why', () => {
    const enhance = read<EnhanceBundle>('enhance.json');
    const withCrafts: PlannerTextData = {
      ...data,
      craftLookups: craftLookups(read<CraftingBundle>('crafting.json'), enhance, data.bases),
      typeByCode: new Map(read<TypesBundle>('types.json').types.map((type) => [type.code, type])),
    };
    const quiverOutcome = enhance.corruptionOutcomes.find((outcome) => outcome.slot === 'quiver' && outcome.mods.some((mod) => mod.stats));
    if (quiverOutcome === undefined) throw new Error('no quiver corruption with stats');
    const view = renderPlannedItem(
      {
        v: 1,
        base: 'aq2',
        q: 'magic',
        ilvl: 99,
        affixes: [],
        crafts: [
          { kind: 'corruption', slot: 'quiver', roll: quiverOutcome.roll },
          { kind: 'corruption', slot: 'shield', roll: 1 },
          { kind: 'forge', forge: 'rune', key: 'r09' },
        ],
      },
      withCrafts
    );
    const [quiver, shield, forge] = view.enhancements;
    expect(quiver?.lines.length).toBeGreaterThan(0);
    expect(quiver?.stale).toBe(false);
    expect(shield).toMatchObject({ lines: [], stale: true, notAdded: ['Made for another kind of item, so nothing is added.'] });
    expect(forge).toMatchObject({ lines: [], stale: true, notAdded: ['Cannot be applied to a quiver.'] });
    expect(view.addedUp.lines).toEqual(quiver?.lines);
  });
});
