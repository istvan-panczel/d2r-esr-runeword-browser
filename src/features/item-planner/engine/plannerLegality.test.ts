import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { eligibleAffixes } from '@/features/game-data/engine/affixEligibility';
import { craftLookups } from '@/features/builds/utils/crafts';
import type {
  Affix,
  AffixesBundle,
  BaseItem,
  BasesBundle,
  CraftingBundle,
  EnhanceBundle,
  TypesBundle,
} from '@/features/game-data/engine/schema';
import {
  affixBlockText,
  affixStatuses,
  extraAffixPerk,
  baseQualities,
  defaultQuality,
  enhancementProblems,
  isPlannerBase,
  itemProblems,
  type AffixStatus,
} from './plannerLegality';
import {
  A_OTHER,
  A_SWORD,
  AFFIXES,
  ARMOR,
  CHARM,
  NECRO_HEAD,
  P_ARMOR,
  P_COMMON,
  P_EXCLUDED,
  P_FINE,
  P_FOURTH,
  P_JEWEL,
  P_LOW,
  P_MECHANIC,
  P_NECRO,
  P_REVERSED,
  P_SHARED,
  P_SHARP,
  P_THIRD,
  pick,
  planned,
  QUIVER,
  RING,
  S_MIGHT,
  S_RING,
  S_SHARED,
  S_TWO,
  MAGIC_ONLY,
  POTION,
  SWORD,
  TYPES,
} from './plannerRules.mock';

const statusOf = (list: AffixStatus[], affix: Affix) => list.find((status) => status.affix === affix);
const reasonsOf = (item = planned(), affix: Affix, base: BaseItem = SWORD) => {
  const statuses = affixStatuses(item, base, AFFIXES);
  const list = affix.kind === 'p' ? statuses.prefixes : affix.kind === 's' ? statuses.suffixes : statuses.automods;
  return statusOf(list, affix)?.reasons;
};

describe('extraAffixPerk', () => {
  it('gives Scribe’s Blessing to weapons and armour, Hidden Potential to rings and amulets', () => {
    expect(extraAffixPerk(SWORD)).toBe('scribes-blessing');
    expect(extraAffixPerk(ARMOR)).toBe('scribes-blessing');
    expect(extraAffixPerk(RING)).toBe('hidden-potential');
    expect(extraAffixPerk({ ancestors: ['amul', 'misc'] })).toBe('hidden-potential');
  });

  it('gives nothing to a quiver (no weap ancestor) or a charm', () => {
    expect(extraAffixPerk(QUIVER)).toBeNull();
    expect(extraAffixPerk(CHARM)).toBeNull();
  });
});

describe('affixStatuses', () => {
  it('computes the affix level from the item level and the base', () => {
    expect(affixStatuses(planned({ ilvl: 30 }), SWORD, AFFIXES).alvl).toBe(25);
    expect(affixStatuses(planned(), SWORD, AFFIXES).alvl).toBe(99);
  });

  it('allows a plain affix', () => {
    expect(reasonsOf(planned(), P_SHARP)).toEqual([]);
  });

  it('leaves out rows without text', () => {
    expect(affixStatuses(planned(), SWORD, AFFIXES).suffixes.some((status) => status.affix.name === '')).toBe(false);
  });

  it('blocks on type: no itype among the ancestors, or an etype among them', () => {
    expect(reasonsOf(planned(), P_ARMOR)).toEqual(['type']);
    expect(reasonsOf(planned(), P_EXCLUDED)).toEqual(['type']);
    expect(reasonsOf(planned(), P_ARMOR, ARMOR)).toEqual([]);
  });

  it('blocks on affix level, too low and too high (maxLvl 0 = no maximum)', () => {
    expect(reasonsOf(planned({ ilvl: 30 }), P_FINE)).toEqual(['alvl-low']);
    expect(reasonsOf(planned({ ilvl: 45 }), P_FINE)).toEqual([]);
    expect(reasonsOf(planned({ ilvl: 30 }), P_LOW)).toEqual(['alvl-high']);
    expect(reasonsOf(planned({ ilvl: 25 }), P_LOW)).toEqual([]);
    expect(reasonsOf(planned({ ilvl: 99 }), P_SHARP)).toEqual([]);
  });

  it('blocks a non-rare affix on a rare item only', () => {
    expect(reasonsOf(planned({ q: 'rare' }), P_COMMON)).toEqual(['not-rare']);
    expect(reasonsOf(planned({ q: 'magic' }), P_COMMON)).toEqual([]);
  });

  it('allows a class affix on a classless base and its own class, blocks it on another class', () => {
    expect(reasonsOf(planned(), P_NECRO, SWORD)).toEqual([]);
    expect(reasonsOf(planned({ base: 'nec' }), P_NECRO, NECRO_HEAD)).toEqual([]);
    const otherClass = { ...NECRO_HEAD, cls: 'pal' as const };
    expect(reasonsOf(planned({ base: 'nec' }), P_NECRO, otherClass)).toEqual(['class']);
  });

  it('blocks an affix whose group is on the item, also across prefixes and suffixes (group 14)', () => {
    const item = planned({ affixes: [pick(P_SHARED)] });
    expect(reasonsOf(item, S_SHARED)).toEqual(['group']);
    // the picked affix itself is not blocked by its own group
    expect(reasonsOf(item, P_SHARED)).toEqual([]);
  });

  it('blocks when the slots are full: magic 1 + 1, rare 3 + 3', () => {
    const magic = planned({ q: 'magic', affixes: [pick(P_SHARP)] });
    expect(reasonsOf(magic, P_THIRD)).toEqual(['slots-full']);
    expect(reasonsOf(magic, S_MIGHT)).toEqual([]);
    const rare = planned({ affixes: [pick(P_SHARP), pick(P_THIRD), pick(P_FOURTH)] });
    expect(reasonsOf(rare, P_JEWEL)).toEqual(['slots-full']);
    expect(reasonsOf(rare, S_MIGHT)).toEqual([]);
    // a picked one is never "slots full" for itself
    expect(reasonsOf(rare, P_SHARP)).toEqual([]);
  });

  it('allows one overflow affix with the perk, none on a base without the perk', () => {
    const full = [pick(P_SHARP), pick(P_THIRD), pick(P_FOURTH)];
    expect(reasonsOf(planned({ extra: true, affixes: full }), P_JEWEL)).toEqual([]);
    expect(reasonsOf(planned({ extra: true, affixes: [...full, pick(P_JEWEL)] }), S_MIGHT)).toEqual([]);
    const fullWithS = [...full, pick(P_JEWEL), pick(S_MIGHT), pick(S_SHARED), pick(S_TWO)];
    expect(reasonsOf(planned({ extra: true, affixes: fullWithS }), S_RING)).toEqual(['slots-full']);

    const quiver = planned({ base: 'aq2', q: 'magic', extra: true, affixes: [pick(P_JEWEL)] });
    expect(reasonsOf(quiver, P_SHARP, QUIVER)).toEqual(['type', 'slots-full']);
  });

  it('lists every reason of a blocked affix', () => {
    const item = planned({ ilvl: 30, affixes: [pick(P_SHARP), pick(P_THIRD), pick(P_FOURTH)] });
    const fine = { ...P_FINE, rare: false, group: 1 };
    const statuses = affixStatuses(item, SWORD, [...AFFIXES, fine]);
    expect(statusOf(statuses.prefixes, fine)?.reasons).toEqual(['not-rare', 'alvl-low', 'group', 'slots-full']);
  });

  it('takes automods from the base pool only, with the same level check', () => {
    expect(reasonsOf(planned(), A_SWORD)).toEqual([]);
    expect(reasonsOf(planned(), A_OTHER)).toEqual(['automod-pool']);
    expect(reasonsOf(planned({ base: 'arm' }), A_SWORD, ARMOR)).toEqual(['type', 'automod-pool']);
    const late = { ...A_SWORD, id: 9, lvl: 60 };
    const statuses = affixStatuses(planned({ ilvl: 30 }), SWORD, [...AFFIXES, late]);
    expect(statusOf(statuses.automods, late)?.reasons).toEqual(['alvl-low']);
    // automods never fill prefix/suffix slots and do not clash with their groups
    expect(reasonsOf(planned({ affixes: [pick(A_SWORD)] }), P_NECRO)).toEqual([]);
  });

  it('reports the picked affixes in order, with overflow and outdated ones', () => {
    const item = planned({
      q: 'magic',
      affixes: [pick(P_SHARP), pick(P_THIRD), { k: 's', id: 77, name: 'of Gone', sig: '1:x', rolls: [] }, pick(S_SHARED), pick(P_SHARED)],
    });
    const { picked } = affixStatuses(item, SWORD, AFFIXES);
    expect(picked.map((status) => status.reasons)).toEqual([
      [],
      ['slots-full'],
      ['outdated'],
      ['group', 'slots-full'],
      ['group', 'slots-full'],
    ]);
    expect(picked[2]?.affix).toBeNull();
  });
});

describe('base qualities', () => {
  it('reads the type flags: normal-only types are no planner bases, rare only where the type allows it', () => {
    expect(baseQualities(SWORD, TYPES)).toEqual(['magic', 'rare']);
    expect(baseQualities(RING, TYPES)).toEqual(['magic', 'rare']);
    expect(baseQualities(MAGIC_ONLY, TYPES)).toEqual(['magic']);
    expect(baseQualities(POTION, TYPES)).toEqual([]);
    expect(baseQualities({ type: 'none' }, TYPES)).toEqual(['magic', 'rare']);
    expect(defaultQuality(SWORD, TYPES)).toBe('rare');
    expect(defaultQuality(MAGIC_ONLY, TYPES)).toBe('magic');
    expect(isPlannerBase(SWORD, TYPES)).toBe(true);
    expect(isPlannerBase(QUIVER, TYPES)).toBe(true);
    expect(isPlannerBase(MAGIC_ONLY, TYPES)).toBe(true);
    expect(isPlannerBase(POTION, TYPES)).toBe(false);
    expect(isPlannerBase(CHARM, TYPES)).toBe(false);
  });
});

describe('affixBlockText', () => {
  it('words each reason plainly', () => {
    const ctx = { kind: 'p' as const, affix: { lvl: 45, maxLvl: 40, cls: 'nec' as const }, alvl: 30 };
    expect(affixBlockText('alvl-low', ctx)).toBe('Item level too low (needs affix level 45, this item has 30)');
    expect(affixBlockText('alvl-high', ctx)).toBe('Item level too high (affix level at most 40, this item has 30)');
    expect(affixBlockText('class', ctx)).toBe('Necromancer items only');
    expect(affixBlockText('slots-full', ctx)).toBe('No free prefix slot');
    expect(affixBlockText('slots-full', { ...ctx, kind: 's' })).toBe('No free suffix slot');
    const all = ['type', 'alvl-low', 'alvl-high', 'group', 'not-rare', 'class', 'slots-full', 'automod-pool', 'outdated'] as const;
    for (const block of all) expect(affixBlockText(block, { kind: 'a', affix: null, alvl: 1 }).length).toBeGreaterThan(5);
  });
});

describe('itemProblems', () => {
  const problems = (item = planned(), ...rest: [BaseItem | undefined] | []) =>
    itemProblems(item, rest.length === 0 ? SWORD : rest[0], AFFIXES, TYPES);

  it('is empty for a legal item', () => {
    const item = planned({
      extra: true,
      sockets: 4,
      socketed: ['r01'],
      affixes: [pick(P_SHARP, [15, 6]), pick(P_THIRD), pick(P_FOURTH), pick(P_JEWEL), pick(S_MIGHT), pick(A_SWORD)],
    });
    expect(problems(item)).toEqual([]);
    expect(problems(planned({ base: 'arm', def: 120, eth: true }), ARMOR)).toEqual([]);
    expect(problems(planned({ base: 'rin', affixes: [pick(P_JEWEL), pick(S_RING)], sockets: 1 }), RING)).toEqual([]);
  });

  it('reports an unknown base', () => {
    expect(problems(planned({ base: 'zzz' }), undefined)).toEqual(['Unknown base item "zzz"']);
  });

  it('reports a base the planner does not cover, ethereal and defence problems', () => {
    expect(problems(planned({ base: 'cm1' }), CHARM)).toContain(
      'CM1 cannot be planned: only weapons, armour, rings, amulets, quivers and jewels'
    );
    expect(problems(planned({ base: 'rin', eth: true }), RING)).toContain(
      'Only weapons and armour can be ethereal (not quivers, rings, amulets or jewels)'
    );
    expect(problems(planned({ base: 'aq2', eth: true }), QUIVER)).toContain(
      'Only weapons and armour can be ethereal (not quivers, rings, amulets or jewels)'
    );
    expect(problems(planned({ def: 5 }))).toContain('SWD has no defence');
    expect(problems(planned({ base: 'arm', def: 121 }), ARMOR)).toContain("Base defence 121 is outside the base's range (100-120)");
  });

  it('refuses a normal-only base, and rare where the type cannot be rare', () => {
    expect(problems(planned({ base: 'gps', q: 'magic' }), POTION)).toEqual(['GPS cannot be magic or rare']);
    expect(problems(planned({ base: 'mgo' }), MAGIC_ONLY)).toEqual(['MGO cannot be rare']);
    expect(problems(planned({ base: 'mgo', q: 'magic' }), MAGIC_ONLY)).toEqual([]);
  });

  it('reports too many prefixes and suffixes, with and without the perk', () => {
    const magic = planned({ q: 'magic', affixes: [pick(P_SHARP), pick(P_THIRD), pick(S_MIGHT), pick(S_TWO)] });
    expect(problems(magic)).toEqual(['Too many prefixes: 2 (a magic item has 1)', 'Too many suffixes: 2 (a magic item has 1)']);
    expect(problems({ ...magic, extra: true })).toEqual([
      'Too many prefixes: 2 (a magic item has 1, plus one extra affix from the perk)',
      'Too many suffixes: 2 (a magic item has 1, plus one extra affix from the perk)',
    ]);
    expect(problems({ ...magic, affixes: magic.affixes.slice(0, 3), extra: true })).toEqual([]);
  });

  it('reports the perk on a base it does not apply to, and counts no overflow there', () => {
    const quiver = planned({ base: 'aq2', q: 'magic', extra: true, affixes: [pick(P_JEWEL), pick(P_REVERSED)] });
    const result = problems(quiver, QUIVER);
    expect(result).toContain('The extra-affix perk does not apply to AQ2');
    expect(result).toContain('Too many prefixes: 2 (a magic item has 1)');
  });

  it('reports a duplicate group once, and each blocked affix with its reasons', () => {
    const item = planned({ ilvl: 30, affixes: [pick(P_SHARED), pick(S_SHARED), pick(P_FINE), pick(P_COMMON)] });
    expect(problems(item)).toEqual([
      'Prefix "Shared" and Suffix "of Shared" are of the same group: only one can be on an item',
      'Prefix "Fine": Item level too low (needs affix level 40, this item has 25)',
      'Prefix "Common": Cannot roll on rare items',
    ]);
  });

  it('reports outdated affixes and rolls outside their range', () => {
    const item = planned({
      affixes: [
        { k: 'p', id: 50, name: 'Gone', sig: '1:x', rolls: [] },
        pick(P_SHARP, [21, 5]),
        pick(S_MIGHT, [1, 2]),
        pick(P_REVERSED, [-30]),
      ],
    });
    expect(problems(item)).toEqual([
      'Prefix "Gone": Outdated affix: no longer in the game data',
      'Prefix "Sharp": roll 21 is outside its range (10 to 20)',
      'Suffix "of Might": 2 rolls stored, the affix has 1',
    ]);
    // Mechanic's is a fixed (text-only) mod: its stored roll is ignored, its socket count is the mod's value
    expect(problems(planned({ sockets: 3, affixes: [pick(P_MECHANIC, [7])] }))).toEqual([]);
  });

  it('checks sockets against the base limit at the item level and the fillers', () => {
    expect(problems(planned({ ilvl: 25, sockets: 3 }))).toEqual(['3 sockets: SWD allows up to 2 at item level 25']);
    expect(problems(planned({ ilvl: 26, sockets: 3 }))).toEqual([]);
    // a quiver: 1 socket at any item level (the cube adds it; its socketCaps are 0)
    expect(problems(planned({ base: 'aq2', ilvl: 1, sockets: 1 }), QUIVER)).toEqual([]);
    expect(problems(planned({ base: 'aq2', sockets: 2 }), QUIVER)).toContain('2 sockets: AQ2 allows up to 1 at item level 99');
    expect(problems(planned({ sockets: 1, socketed: ['a', 'b'] }))).toContain('2 socket fillers in 1 sockets');
  });

  it('checks the socket count against a Socketed affix', () => {
    expect(problems(planned({ affixes: [pick(P_MECHANIC)], sockets: 3 }))).toEqual([]);
    expect(problems(planned({ affixes: [pick(P_MECHANIC)] }))).toEqual(['The socket count (0) does not match the Socketed affix (3)']);
    // capped at the base limit at the item level
    expect(problems(planned({ ilvl: 20, affixes: [pick(P_MECHANIC)], sockets: 2 }))).toEqual([]);
  });

  it('reports an automod on a base without that pool', () => {
    expect(problems(planned({ affixes: [pick(A_OTHER)] }))).toEqual([
      'Automatic affix "Auto Other": Not in this base\'s automatic affix pool',
    ]);
  });
});

describe('with the real game data', () => {
  const read = <T>(file: string) => JSON.parse(readFileSync(resolve(process.cwd(), 'public/game-data', file), 'utf8')) as T;
  const { affixes } = read<AffixesBundle>('affixes.json');
  const { bases } = read<BasesBundle>('bases.json');
  const { types } = read<TypesBundle>('types.json');
  const byCode = (code: string) => {
    const found = bases.find((entry) => entry.code === code);
    if (found === undefined) throw new Error(`no base ${code}`);
    return found;
  };

  it('agrees with eligibleAffixes on an empty item for every gear base and both qualities', () => {
    for (const b of bases.filter((entry) => entry.kind !== 'misc' || entry.ancestors.some((code) => code === 'ring' || code === 'amul'))) {
      for (const q of ['magic', 'rare'] as const) {
        const item = planned({ base: b.code, q, ilvl: 60 });
        const statuses = affixStatuses(item, b, affixes);
        const eligible = eligibleAffixes({ affixes, base: b, ancestors: b.ancestors, ilvl: 60, quality: q, includeAutomagic: true });
        const ids = (list: { affix: Affix }[]) => list.filter((entry) => entry.affix.text.length > 0).map((entry) => entry.affix.id);
        const ok = (list: AffixStatus[]) => ids(list.filter((status) => status.ok));
        expect(ok(statuses.prefixes)).toEqual(ids(eligible.prefixes));
        expect(ok(statuses.suffixes)).toEqual(ids(eligible.suffixes));
        expect(ok(statuses.automods)).toEqual(ids(eligible.automagic));
      }
    }
  });

  it('applies the shared group 14 across prefixes and suffixes (its prefixes are jewel-only)', () => {
    const b = byCode('jew');
    const fitsJewel = (affix: Affix) => affix.group === 14 && affix.text.length > 0 && affix.itypes.includes('jewl');
    const prefix = affixes.find((affix) => affix.kind === 'p' && fitsJewel(affix));
    const suffix = affixes.find((affix) => affix.kind === 's' && fitsJewel(affix));
    if (prefix === undefined || suffix === undefined) throw new Error('group 14 data changed');
    const statuses = affixStatuses(planned({ base: b.code, q: 'magic', affixes: [pick(prefix)] }), b, affixes);
    expect(statuses.suffixes.find((status) => status.affix === suffix)?.reasons).toContain('group');
  });

  it('has no plannable suffix in group 101 (its only suffix is the textless s1466)', () => {
    const suffixes = affixes.filter((affix) => affix.kind === 's' && affix.group === 101);
    expect(suffixes.filter((affix) => affix.text.length > 0)).toEqual([]);
  });

  it('gives the real ring and amulet Hidden Potential and the quiver no perk', () => {
    expect(extraAffixPerk(byCode('rin'))).toBe('hidden-potential');
    expect(extraAffixPerk(byCode('amu'))).toBe('hidden-potential');
    expect(extraAffixPerk(byCode('aq2'))).toBeNull();
  });

  it('builds a legal rare from the first allowed affixes of a real base', () => {
    const b = byCode('rin');
    let item = planned({ base: b.code, ilvl: 99 });
    for (let i = 0; i < 6; i++) {
      const statuses = affixStatuses(item, b, affixes);
      const pickedIds = new Set(item.affixes.map((entry) => `${entry.k}${String(entry.id)}`));
      const next = [...statuses.prefixes, ...statuses.suffixes].find(
        (status) => status.ok && !pickedIds.has(`${status.affix.kind}${String(status.affix.id)}`)
      );
      if (next === undefined) break;
      item = { ...item, affixes: [...item.affixes, pick(next.affix)] };
    }
    expect(item.affixes).toHaveLength(6);
    expect(itemProblems(item, b, affixes, types)).toEqual([]);
  });

  it('lists the enhancements that do not fit the base (a quiver: corruptions of its own only), with the enhancement data', () => {
    const lookups = craftLookups(read<CraftingBundle>('crafting.json'), read<EnhanceBundle>('enhance.json'), bases);
    const typeByCode = new Map(types.map((type) => [type.code, type]));
    const arrows = byCode('aq2');
    const quiver = planned({
      base: 'aq2',
      crafts: [
        { kind: 'corruption', slot: 'quiver', roll: 1 },
        { kind: 'corruption', slot: 'shield', roll: 1 },
        { kind: 'anointment', itemType: 'shie', roll: 1 },
        { kind: 'forge', forge: 'rune', key: 'r09' },
        { kind: 'dstone', material: 'hh2', uses: 2 },
        { kind: 'meld', material: 'grb', uses: 1 },
      ],
    });
    const expected = [
      'Corruption: made for another kind of item, so nothing is added.',
      'Anointment: cannot be applied to a quiver.',
      'Forging: cannot be applied to a quiver.',
      'D-stoning: cannot be applied to a quiver.',
      'Gem melding: cannot be applied to a quiver.',
    ];
    expect(enhancementProblems(quiver, arrows, { craftLookups: lookups, typeByCode })).toEqual(expected);
    expect(itemProblems(quiver, arrows, affixes, types, undefined, { craftLookups: lookups, typeByCode })).toEqual(expected);
    // without the enhancement data nothing is checked
    expect(itemProblems(quiver, arrows, affixes, types)).toEqual([]);
    // a sword with an axe anointment: outdated; its own corruption and anointment fit
    const sword = byCode('crs');
    const swordCrafts = planned({
      base: 'crs',
      crafts: [
        { kind: 'corruption', slot: 'weapon', roll: 1 },
        { kind: 'anointment', itemType: 'swor', roll: 1 },
        { kind: 'anointment', itemType: 'axe', roll: 1 },
      ],
    });
    expect(enhancementProblems(swordCrafts, sword, { craftLookups: lookups, typeByCode })).toEqual([
      'Anointment: outdated for this item (pick it again), so nothing is added.',
    ]);
    // a D-stoning with no row for weapons (Holy Symbol + Stamina Potion): cannot be applied, listed with the others
    const swordStack = planned({ base: 'crs', crafts: [{ kind: 'dstone', material: 'hly', switchItem: 'vps', uses: 1 }] });
    const stackProblem = ['D-stoning: cannot be applied to a weapon.'];
    expect(enhancementProblems(swordStack, sword, { craftLookups: lookups, typeByCode })).toEqual(stackProblem);
    expect(itemProblems(swordStack, sword, affixes, types, undefined, { craftLookups: lookups, typeByCode })).toEqual(stackProblem);
    // a magic item with a runeword: rune forging has nru on every weapon row
    const swordRuneword = planned({
      base: 'crs',
      q: 'magic',
      rw: { key: 'x', name: 'X', rolls: [] },
      crafts: [
        { kind: 'forge', forge: 'rune', key: 'r19' },
        // every corruption and anointment row has nru too; D-stoning has none
        { kind: 'corruption', slot: 'weapon', roll: 1 },
        { kind: 'anointment', itemType: 'swor', roll: 1 },
        { kind: 'dstone', material: 'ppp', uses: 1 },
      ],
    });
    expect(enhancementProblems(swordRuneword, sword, { craftLookups: lookups, typeByCode })).toEqual([
      'Forging: cannot be applied to a runeword.',
      'Corruption: cannot be applied to a runeword.',
      'Anointment: cannot be applied to a runeword.',
    ]);
  });
});
