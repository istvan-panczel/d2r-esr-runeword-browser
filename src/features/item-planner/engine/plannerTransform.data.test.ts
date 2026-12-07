/**
 * Transformed gloves, belts and boots (plannerTransform.ts) on the committed bundles: the affix rules follow `rolledAs`,
 * the reducer keeps what fits, the problems, the enhancement target and the share code.
 */
import { readFileSync } from 'fs';
import { resolve } from 'path';
import { describe, expect, it } from 'vitest';
import { baseEnhancementTarget, craftLookups, craftsStoppedFitting, stoppedFittingText } from '@/features/builds/utils/crafts';
import type { AffixesBundle, BaseItem, BasesBundle, CraftingBundle, EnhanceBundle, TypesBundle } from '@/features/game-data/engine/schema';
import { asPlannedItem, type PlannedItem } from '../model/plannedItem';
import { decodePlannedItem, encodePlannedItem } from './plannerCode';
import {
  affixStatuses,
  canAddAffix,
  isMeldBeforeTransformHint,
  itemProblems,
  meldBeforeTransformHint,
  toPlannedAffix,
} from './plannerLegality';
import { rolledAsChangeMessage, transformEndedMessage, baseChangeMessage } from './plannerPreview';
import { magicAffixes, plannerActions, reducePlanner, type PlannerRules } from './plannerReducer';
import { affixBaseOf, plannedTargetOptions, rareCounterparts, transformNote, transformOptions, transformProblem } from './plannerTransform';

const read = <T>(file: string) => JSON.parse(readFileSync(resolve(process.cwd(), 'public/game-data', file), 'utf8')) as T;
const { affixes } = read<AffixesBundle>('affixes.json');
const { bases } = read<BasesBundle>('bases.json');
const { types } = read<TypesBundle>('types.json');
const lookups = craftLookups(read<CraftingBundle>('crafting.json'), read<EnhanceBundle>('enhance.json'), bases);
const typeByCode = new Map(types.map((type) => [type.code, type]));
const rules: PlannerRules = { bases, affixes, types, runewords: [] };
const data = { bases, craftLookups: lookups, typeByCode };

const byCode = (code: string): BaseItem => {
  const found = bases.find((entry) => entry.code === code);
  if (found === undefined) throw new Error(`no base ${code}`);
  return found;
};
const affix = (kind: 'p' | 's' | 'a', id: number) => {
  const found = affixes.find((entry) => entry.kind === kind && entry.id === id);
  if (found === undefined) throw new Error(`no affix ${kind}${String(id)}`);
  return found;
};
const item = (over: Partial<PlannedItem>): PlannedItem => ({ v: 1, base: 'ytb', q: 'rare', ilvl: 99, affixes: [], ...over });

// Gladiator Boots (ytb) and their belt counterpart Military Belt (atb), both qlvl 70
const boots = byCode('ytb');
const belt = byCode('atb');
// "of Shielding" (s589): helms, body armour, shields, belts, staves and wands; not boots
const shielding = affix('s', 589);
// a rare suffix boots roll and belts do not
const bootsOnly = affixes.find(
  (entry) =>
    entry.kind === 's' &&
    entry.rare &&
    entry.freq > 0 &&
    entry.text.length > 0 &&
    entry.lvl <= 99 &&
    entry.maxLvl === 0 &&
    entry.itypes.includes('boot') &&
    !entry.itypes.some((code) => ['armo', 'belt'].includes(code))
);

describe('transformed items: the data', () => {
  it('lists the rare counterparts and the crafter choices (own base first)', () => {
    expect(rareCounterparts(boots).sort()).toEqual(['atb', 'ytg']);
    expect(transformOptions(boots, bases)).toEqual([
      { code: 'ytb', kind: 'Boots', name: 'Gladiator Boots', own: true },
      { code: 'ytg', kind: 'Gloves', name: 'Gladiator Gauntlets', own: false },
      { code: 'atb', kind: 'Belt', name: 'Military Belt', own: false },
    ]);
    expect(transformOptions(byCode('cap'), bases)).toEqual([]);
    expect(transformOptions(byCode('m10'), bases)).toEqual([]);
  });
});

describe('transformed items: the affix rules follow the rolled-as base', () => {
  it('a belt-only suffix is legal on boots rolled as a belt, a boots-only suffix then is not', () => {
    expect(bootsOnly).toBeDefined();
    if (bootsOnly === undefined) return;
    const asBelt = item({ rolledAs: 'atb' });
    expect(affixBaseOf(asBelt, boots, bases)).toBe(belt);
    const statuses = affixStatuses(asBelt, boots, affixes, types, belt);
    const status = (id: number) => statuses.suffixes.find((entry) => entry.affix.id === id);
    expect(status(shielding.id)?.ok).toBe(true);
    expect(status(bootsOnly.id)?.reasons).toContain('type');
    // the item's own rules without rolledAs
    const own = affixStatuses(item({}), boots, affixes, types);
    expect(own.suffixes.find((entry) => entry.affix.id === shielding.id)?.reasons).toContain('type');
    expect(own.suffixes.find((entry) => entry.affix.id === bootsOnly.id)?.ok).toBe(true);
  });

  it('the Muscle Wrap automod pool (group 307) on Iron Guards rolled as a Muscle Wrap', () => {
    const guards = byCode('irg');
    const wrap = byCode('msb');
    const empowering = affix('a', 43);
    expect([guards.autoGroup, wrap.autoGroup]).toEqual([320, 307]);
    const asWrap = item({ base: 'irg', rolledAs: 'msb' });
    expect(canAddAffix(asWrap, guards, affixes, empowering, types, wrap)).toBe(true);
    expect(canAddAffix(item({ base: 'irg' }), guards, affixes, empowering, types)).toBe(false);
  });

  it('itemProblems judges the affixes on the rolled-as base and reports a bad rolledAs', () => {
    const withShielding = item({ rolledAs: 'atb', affixes: [toPlannedAffix(shielding, affixes)] });
    expect(itemProblems(withShielding, boots, affixes, types, [], data)).toEqual([]);
    expect(itemProblems({ ...withShielding, rolledAs: undefined }, boots, affixes, types, [], data)).toEqual([
      'Suffix "of Shielding": Cannot roll on this item type',
    ]);
    // Heavy Boots (vbt) are no counterpart of Sash (lbl)
    expect(transformProblem({ rolledAs: 'lbl', q: 'rare' }, byCode('vbt'), bases)).toBe('Sash cannot be transformed into Heavy Boots');
    expect(itemProblems(item({ base: 'vbt', rolledAs: 'lbl' }), byCode('vbt'), affixes, types, [], data)).toEqual([
      'Sash cannot be transformed into Heavy Boots',
    ]);
    expect(itemProblems(item({ q: 'magic', rolledAs: 'atb' }), boots, affixes, types, [], data)[0]).toBe(
      'Only rare items can be transformed (affixes rolled as another item type)'
    );
    expect(transformProblem({ rolledAs: 'zzz', q: 'rare' }, boots, bases)).toBe(
      'Affixes rolled as "zzz": that base is not in the current game data'
    );
    expect(transformProblem({ rolledAs: 'cap', q: 'rare' }, byCode('cap'), bases)).toBe('Cap cannot be transformed');
    expect(transformProblem({ rolledAs: 'ytb', q: 'rare' }, boots, bases)).toBeUndefined();
  });

  it('an invalid rolledAs leaves the affixes on the own base and the item untransformed: one problem line', () => {
    // Sharkskin Gloves (xvg) "rolled as" a Crystal Sword (9cr), with a suffix gloves roll and swords do not
    const glovesOnly = affixes.find(
      (entry) =>
        entry.kind === 's' &&
        entry.rare &&
        entry.freq > 0 &&
        entry.text.length > 0 &&
        entry.lvl <= 50 &&
        entry.maxLvl === 0 &&
        entry.itypes.includes('glov') &&
        !entry.itypes.some((code) => ['armo', 'weap', 'swor', 'mele'].includes(code))
    );
    expect(glovesOnly).toBeDefined();
    if (glovesOnly === undefined) return;
    const sharkskin = byCode('xvg');
    const sword = item({ base: 'xvg', rolledAs: '9cr', affixes: [toPlannedAffix(glovesOnly, affixes)] });
    expect(affixBaseOf(sword, sharkskin, bases)).toBe(sharkskin);
    expect(itemProblems(sword, sharkskin, affixes, types, [], data)).toEqual([
      transformProblem(sword, sharkskin, bases) ?? 'a transform problem',
    ]);
    expect(plannedTargetOptions(sword, sharkskin)).toEqual({ transformed: false });
    // a magic item with rolledAs: its own base, its own type's enhancements (a belt corruption adds nothing)
    const magic = item({ q: 'magic', rolledAs: 'atb', crafts: [{ kind: 'corruption', slot: 'belt', roll: 1 }] });
    expect(affixBaseOf(magic, boots, bases)).toBe(boots);
    expect(plannedTargetOptions(magic, boots)).toEqual({ transformed: false });
    expect(baseEnhancementTarget(boots, typeByCode, lookups, plannedTargetOptions(magic, boots))?.families).toEqual(['boots']);
    expect(itemProblems(magic, boots, affixes, types, [], data)).toEqual([
      'Only rare items can be transformed (affixes rolled as another item type)',
      'Corruption: made for another kind of item, so nothing is added.',
    ]);
    expect(transformNote(magic, boots, bases)).toBeUndefined();
  });
});

describe('transformed items: the reducer', () => {
  const reduce = (state: PlannedItem, action: Parameters<typeof plannerActions.setRolledAs>[0]) =>
    reducePlanner(state, plannerActions.setRolledAs(action), rules);

  it('sets, changes and clears rolledAs, keeping the affixes that still fit and the enhancements', () => {
    if (bootsOnly === undefined) return;
    const crafts = [{ kind: 'meld', material: 'grb', uses: 1, as: 'gloves' } as const];
    const start = item({ affixes: [toPlannedAffix(bootsOnly, affixes)], crafts });
    const asBelt = reduce(start, 'atb');
    expect(asBelt).toMatchObject({ rolledAs: 'atb', affixes: [], crafts });
    expect(asBelt === null ? null : rolledAsChangeMessage(start, asBelt, belt)).toBe(
      'Affixes rolled as a belt: removed 1 affix that cannot roll on a belt.'
    );
    const withShielding = reducePlanner(asBelt, plannerActions.addAffix('s', shielding.id), rules);
    expect(withShielding?.affixes.map((entry) => entry.id)).toEqual([shielding.id]);
    // rolled as itself (turned back): "of Shielding" cannot roll on boots
    const back = withShielding === null ? null : reduce(withShielding, 'ytb');
    expect(back).toMatchObject({ rolledAs: 'ytb', affixes: [], crafts });
    const cleared = back === null ? null : reduce(back, null);
    expect(cleared).not.toHaveProperty('rolledAs');
    // un-transforming: the meld made as gloves now adds nothing, and the message says so
    const target = (state: PlannedItem) => baseEnhancementTarget(boots, typeByCode, lookups, plannedTargetOptions(state, boots));
    const before = back === null ? undefined : target(back);
    const after = cleared === null ? undefined : target(cleared);
    if (back === null || cleared === null || before === undefined || after === undefined) throw new Error('no targets');
    const stopped = stoppedFittingText(craftsStoppedFitting(crafts, before, after, lookups));
    expect(stopped).toBe('1 enhancement made as another type now adds nothing.');
    expect(rolledAsChangeMessage(back, cleared, boots, stopped)).toBe(
      'Not transformed: 1 enhancement made as another type now adds nothing.'
    );
    // a code that is no counterpart, and a magic item: nothing changes
    expect(reduce(start, 'lbl')).toBe(start);
    const magic = item({ q: 'magic' });
    expect(reduce(magic, 'atb')).toBe(magic);
  });

  it('a switch to magic ends the transform (with its message); a base change keeps a counterpart', () => {
    const asBelt = item({ rolledAs: 'atb', affixes: [toPlannedAffix(shielding, affixes)] });
    const magic = reducePlanner(asBelt, plannerActions.setQuality('magic'), rules);
    expect(magic).toMatchObject({ q: 'magic', affixes: [] });
    expect(magic).not.toHaveProperty('rolledAs');
    expect(magic === null ? null : transformEndedMessage(asBelt, magic, magicAffixes(asBelt, boots).length, boots)).toBe(
      'Not transformed any more: the transform recipes take rare, set, crafted and unique items, not magic ones. Removed 1 affix that cannot roll on boots.'
    );
    expect(
      magic === null ? null : transformEndedMessage(asBelt, magic, 1, boots, '1 enhancement made as another type now adds nothing.')
    ).toMatch(/boots\. 1 enhancement made as another type now adds nothing\.$/);
    // to the gloves of the tier: Military Belt is their counterpart too, the belt affix stays
    const gloves = reducePlanner(asBelt, plannerActions.setBase('ytg'), rules);
    expect(gloves).toMatchObject({ base: 'ytg', rolledAs: 'atb', affixes: [{ id: shielding.id }] });
    // to the belt itself: rolled as itself now
    expect(reducePlanner(asBelt, plannerActions.setBase('atb'), rules)).toMatchObject({ base: 'atb', rolledAs: 'atb' });
    // to boots of another tier: not a counterpart, the transform and the belt affix go
    const other = reducePlanner(asBelt, plannerActions.setBase('xtb'), rules);
    expect(other).not.toHaveProperty('rolledAs');
    expect(other?.affixes).toEqual([]);
    expect(other === null ? null : baseChangeMessage(asBelt, other, 'Battle Boots')).toBe(
      'Changed the base to Battle Boots: removed 1 affix that cannot roll on it and the transform (the affixes were rolled on a base it cannot be turned into).'
    );
  });
});

describe('transformed items: enhancement target, preview notes, share code', () => {
  it('the planner target of a transformed item holds the three types', () => {
    const target = baseEnhancementTarget(boots, typeByCode, lookups, { transformed: true });
    expect(target?.families).toEqual(['boots', 'gloves', 'belt']);
    expect(baseEnhancementTarget(boots, typeByCode, lookups)?.families).toEqual(['boots']);
  });

  it('says how the item was rolled', () => {
    expect(transformNote(item({ rolledAs: 'atb' }), boots, bases)).toBe('Transformed: affixes rolled as a belt (Military Belt).');
    expect(transformNote(item({ rolledAs: 'ytb' }), boots, bases)).toBe(
      'Transformed item: its affixes are its own (boots); its enhancements can be those of gloves, belts or boots.'
    );
    expect(transformNote(item({}), boots, bases)).toBeUndefined();
  });

  it('round-trips through the share code', () => {
    const planned = item({
      rolledAs: 'atb',
      affixes: [toPlannedAffix(shielding, affixes)],
      crafts: [
        { kind: 'corruption', slot: 'gloves', roll: 1 },
        { kind: 'forge', forge: 'rune', key: 'r19', as: 'belt' },
        { kind: 'meld', material: 'grb', uses: 2, as: 'gloves' },
      ],
    });
    const code = encodePlannedItem(planned);
    expect(code.startsWith('ESRI1-')).toBe(true);
    expect(decodePlannedItem(code)).toEqual({ ok: true, item: planned });
  });
});

describe('Maple Leaves (mapled): model, reducer, target, share code', () => {
  const melded = item({ rolledAs: 'atb', crafts: [{ kind: 'meld', material: 'grb', uses: 2, as: 'gloves' }] });

  it('is an optional true flag after the crafts; anything else is malformed', () => {
    const mapled = { ...melded, mapled: true as const };
    const result = asPlannedItem(Object.fromEntries(Object.entries(mapled).reverse()));
    expect(Object.keys(result ?? {})).toEqual(['v', 'base', 'rolledAs', 'q', 'ilvl', 'affixes', 'crafts', 'mapled']);
    expect(result).toEqual(mapled);
    expect(asPlannedItem({ ...melded, mapled: false })).toBeUndefined();
    expect(asPlannedItem({ ...melded, mapled: 1 })).toBeUndefined();
    expect(asPlannedItem(melded)).not.toHaveProperty('mapled');
  });

  it('is set and cleared by setMapled; a base change clears it with the enhancements', () => {
    const on = reducePlanner(melded, plannerActions.setMapled(true), rules);
    expect(on?.mapled).toBe(true);
    expect(reducePlanner(on, plannerActions.setMapled(false), rules)).toEqual(melded);
    expect(reducePlanner(on, plannerActions.setBase('ytg'), rules)).not.toHaveProperty('mapled');
  });

  it('marks the enhancement target', () => {
    expect(plannedTargetOptions({ ...melded, mapled: true }, boots)).toEqual({ transformed: true, mapled: true });
    expect(plannedTargetOptions(melded, boots)).toEqual({ transformed: true });
    expect(baseEnhancementTarget(boots, typeByCode, lookups, plannedTargetOptions({ ...melded, mapled: true }, boots))?.mapled).toBe(true);
  });

  it('cannot be set on a quiver; a stored one is a problem and can be cleared', () => {
    const arrows = item({ base: 'aq2', q: 'magic', ilvl: 30 });
    expect(reducePlanner(arrows, plannerActions.setMapled(true), rules)).toBe(arrows);
    const stored = asPlannedItem({ ...arrows, mapled: true });
    expect(stored?.mapled).toBe(true);
    if (stored === undefined) return;
    expect(itemProblems(stored, byCode('aq2'), affixes, types, [], data)).toEqual(['Maple Leaves cannot be used on a quiver.']);
    expect(reducePlanner(stored, plannerActions.setMapled(false), rules)).toEqual(arrows);
    // a base change to a quiver clears it
    const on = reducePlanner(melded, plannerActions.setMapled(true), rules);
    expect(reducePlanner(on, plannerActions.setBase('aq2'), rules)).not.toHaveProperty('mapled');
  });

  it('a meld made as another type is a hint (switch and preview), not a problem', () => {
    const target = baseEnhancementTarget(boots, typeByCode, lookups, plannedTargetOptions(melded, boots));
    if (target === undefined) throw new Error('no target');
    const hint =
      'A meld made as Gloves means the item was transformed after it, which needs its added level requirement removed first: tick Maple Leaves to leave it out of the Required Level.';
    expect(meldBeforeTransformHint(melded.crafts ?? [], target, false)).toBe(hint);
    // a build editor's card leaves it out of its notes (the Maple Leaves box shows it)
    expect(isMeldBeforeTransformHint(hint)).toBe(true);
    expect(isMeldBeforeTransformHint("The quiver's quantity is not shown.")).toBe(false);
    expect(meldBeforeTransformHint(melded.crafts ?? [], target, true)).toBeUndefined();
    expect(meldBeforeTransformHint([{ kind: 'meld', material: 'grb', uses: 2 }], target, false)).toBeUndefined();
    expect(itemProblems(melded, boots, affixes, types, [], data)).toEqual([]);
  });

  it('round-trips through the share code', () => {
    const planned: PlannedItem = { ...melded, mapled: true };
    expect(decodePlannedItem(encodePlannedItem(planned))).toEqual({ ok: true, item: planned });
  });
});
