import { readFileSync } from 'fs';
import { resolve } from 'path';
import { describe, expect, it } from 'vitest';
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
import { enhancementLevelReq } from '@/features/item-planner/engine/plannerEnhancementStats';
import { renderPlannedItem } from '@/features/item-planner/engine/plannerItemText';
import { itemProblems } from '@/features/item-planner/engine/plannerLegality';
import { TRANSFORM_LEVEL_NOTE, TRANSFORM_MAPLED_NOTE } from '@/features/item-planner/engine/plannerTransform';
import { affixSignature } from '@/features/item-planner/engine/plannerStats';
import { plannerDataOf } from '@/features/item-planner/hooks/usePlannerData';
import type { PlannedAffix, PlannedItem } from '@/features/item-planner/model/plannedItem';
import type { CraftAnnotation } from '../buildData';
import { baseEnhancementTarget, craftLookups, itemEnhancementTarget } from './crafts';
import { plannedRef } from './buildSnapshot';
import { plannedCardView, plannerTextDataOf } from './plannedItems';

// The committed bundles: a build's planned item card (plannerTextDataOf + the screen's craft lookups, the slot's crafts
// as the enhancements) must show what the Item Planner shows for the same item (usePlannerData's plannerDataOf)
const json = <T>(file: string) => JSON.parse(readFileSync(resolve(__dirname, '../../../../public/game-data', file), 'utf8')) as T;
const bundles = {
  affixes: json<AffixesBundle>('affixes.json'),
  bases: json<BasesBundle>('bases.json'),
  types: json<TypesBundle>('types.json'),
  itemtext: json<ItemTextBundle>('itemtext.json'),
  materials: json<MaterialsBundle>('materials.json'),
  runewords: json<TxtRunewordsBundle>('runewords.json'),
  stash: json<StashBundle>('stash.json'),
};
const enhance = json<EnhanceBundle>('enhance.json');
const lookups = craftLookups(json<CraftingBundle>('crafting.json'), enhance, bundles.bases.bases);

/** The Item Planner page's data, its enhancement data loaded */
const planner = plannerDataOf(bundles, { status: 'ready', lookups });

/** An affix by kind and name whose Enhanced Damage mod tops out at `edMax`, at its best rolls */
function pick(kind: 'p' | 's', name: string, edMax: number): PlannedAffix {
  const affix = bundles.affixes.affixes.find(
    (entry) => entry.kind === kind && entry.name === name && entry.mods.some((mod) => mod.prop === 'dmg%' && mod.max === edMax)
  );
  // Pinned to ESR 3.4's affixes (3.3.04 had a second Bloodlust, p61 with +500%: no longer spawnable since 3.4). When
  // this throws after an ESR update, pick another legal pair whose Enhanced Damage sums past 500% (the storage limit) on
  // a Dimensional Blade and update the names / numbers here and below.
  if (affix === undefined) throw new Error(`no ${kind} "${name}" with up to ${String(edMax)}% Enhanced Damage: re-pin the test item`);
  return {
    k: kind,
    id: affix.id,
    name: affix.name,
    sig: affixSignature(affix, bundles.affixes.affixes),
    rolls: affix.mods.map((mod) => mod.max),
  };
}

/** "Bloodlust Dimensional Blade of Grand Mastery": +400% and +200% Enhanced Damage, more than an item can store (500%) */
const BLADE: PlannedItem = {
  v: 1,
  base: '9cr',
  q: 'magic',
  ilvl: 99,
  affixes: [pick('p', 'Bloodlust', 400), pick('s', 'of Grand Mastery', 200)],
};
const furyRoll = enhance.anointmentOutcomes.find((outcome) => outcome.pool === 'swor' && outcome.label === 'of Fury')?.roll ?? 0;
/** The slot's crafts: every kind, Dragon Stones past their cap */
const CRAFTS: CraftAnnotation[] = [
  { kind: 'corruption', slot: 'weapon', roll: 1, rolls: [175] },
  { kind: 'anointment', itemType: 'swor', roll: furyRoll },
  { kind: 'forge', forge: 'rune', key: 'r09' },
  { kind: 'dstone', material: 'ppp', uses: 30 },
  { kind: 'meld', material: 'skb', uses: 1 },
];

/** The card's view of the item in a slot with these crafts */
const card = (crafts: readonly CraftAnnotation[]) => {
  const view = plannedCardView(BLADE, crafts, plannerTextDataOf(bundles), lookups);
  return renderPlannedItem(view.item, view.data);
};

describe("a build's planned item card and the Item Planner", () => {
  it('show the same numbers for the same item, storage limit included', () => {
    const shown = card([]);
    expect(shown).toEqual(renderPlannedItem(BLADE, planner));
    // Pinned to ESR 3.4 (Dimensional Blade 15 to 37; the affixes' 400% + 200% Enhanced Damage held at 500%: ×6): after an
    // ESR update that changes the base or the affixes, read the planner page's numbers for this item and re-pin them here
    expect(shown.base, 'the Dimensional Blade or its affixes changed: re-pin the damage from the Item Planner').toContain(
      'One-Hand Damage: 90 to 222'
    );
    expect(shown.storage, 'Bloodlust (301 to 400%) or of Grand Mastery (200%) changed: re-pin the sum').toEqual([
      'Own stats: +500% Enhanced Damage, the most an item can store (the sum is +600% Enhanced Damage).',
    ]);
  });

  it('show the same numbers with the slot crafts as the enhancements', () => {
    expect(card(CRAFTS)).toEqual(renderPlannedItem({ ...BLADE, crafts: CRAFTS }, planner));
    expect(card(CRAFTS).enhancements).toHaveLength(CRAFTS.length);
  });

  it('leave the enhancements out (with a note) while the craft data is not loaded', () => {
    const view = plannedCardView(BLADE, CRAFTS, plannerTextDataOf(bundles), undefined);
    const shown = renderPlannedItem(view.item, view.data);
    expect(shown.enhancements).toEqual([]);
    expect(shown.notes).toContain('The enhancement data is not loaded here: the enhancements are not included in these numbers.');
  });

  it('show the same numbers for a transformed glove with enhancements made as the three types', () => {
    // Sharkskin Gloves rolled as a Sharkskin Belt: a corruption as boots, an anointment as gloves, a belt forging, melds
    // as gloves and as boots (one meld counter) and D-stones
    const gloves: PlannedItem = { v: 1, base: 'xvg', rolledAs: 'zvb', q: 'rare', ilvl: 99, affixes: [] };
    const anointment = enhance.anointmentOutcomes.find((outcome) => outcome.pool === 'glov')?.roll ?? 0;
    const crafts: CraftAnnotation[] = [
      { kind: 'corruption', slot: 'boots', roll: 1 },
      { kind: 'anointment', itemType: 'glov', roll: anointment },
      { kind: 'forge', forge: 'rune', key: 'r19', as: 'belt' },
      { kind: 'meld', material: 'grb', uses: 6 },
      { kind: 'meld', material: 'grb', uses: 6, as: 'boots' },
      { kind: 'dstone', material: 'ppp', uses: 2 },
    ];
    const view = plannedCardView(gloves, crafts, plannerTextDataOf(bundles), lookups);
    const shown = renderPlannedItem(view.item, view.data);
    expect(shown).toEqual(renderPlannedItem({ ...gloves, crafts }, planner));
    expect(shown.enhancements.map((entry) => entry.title)).toEqual([
      'Corruption · as Boots',
      expect.stringMatching(/^Anointment · .+$/),
      'Rune Forging · Ko Rune · as Belt',
      'Gem melding · Perfect Ruby ×6',
      'Gem melding · Perfect Ruby ×6 · as Boots',
      'D-stoning · Dragon Stone ×2',
    ]);
    expect(shown.enhancements.every((entry) => !entry.stale)).toBe(true);
    // Added up names the type each was made as, so the two Perfect Ruby melds stay apart
    expect(shown.addedUp.sources).toEqual([
      'Corruption as Boots',
      expect.stringMatching(/^Anointment .+$/),
      'Rune Forging: Ko Rune as Belt',
      'Perfect Ruby ×6',
      'Perfect Ruby ×6 as Boots',
      'Dragon Stone ×2',
    ]);
    expect(shown.addedUp.sources[1]).not.toMatch(/ as /);
    // 6 + 4 melds reach the counter (10 on a non-weapon); +4 level requirement per meld and D-stone use
    expect(shown.enhancements[4]?.notAdded).toContain('Only 4 of the 6 uses add anything: after that no cube recipe applies to this item.');
    expect(shown.notes).toContain('Transformed: affixes rolled as a belt (Sharkskin Belt).');
    // the boots meld says more than the general transform note (meldBeforeTransformHint)
    expect(shown.notes).toContain(
      'A meld made as Boots means the item was transformed after it, which needs its added level requirement removed first: tick Maple Leaves to leave it out of the Required Level.'
    );
    expect(shown.notes).not.toContain(TRANSFORM_LEVEL_NOTE);
    // Pinned to ESR 3.3.04: Sharkskin Gloves 25 + 10 melds and 2 D-stone uses at +4 each
    expect(shown.base).toContain('Required Level: 73');
  });

  it("judge a quiver's slot crafts by the quiver (its own corruptions only), not by the off-hand slot's shield lists", () => {
    const quiverRoll = enhance.corruptionOutcomes.find(
      (outcome) => outcome.slot === 'quiver' && outcome.mods.some((mod) => mod.stats)
    )?.roll;
    if (quiverRoll === undefined) throw new Error('no quiver corruption with stats');
    const arrows: PlannedItem = { v: 1, base: 'aq2', q: 'magic', ilvl: 99, affixes: [], sockets: 1, socketed: ['r01'] };
    const crafts: CraftAnnotation[] = [
      { kind: 'corruption', slot: 'quiver', roll: quiverRoll },
      { kind: 'corruption', slot: 'shield', roll: 1 },
      { kind: 'dstone', material: 'ppp', uses: 2 },
    ];
    const view = plannedCardView(arrows, crafts, plannerTextDataOf(bundles), lookups);
    const shown = renderPlannedItem(view.item, view.data);
    expect(shown).toEqual(renderPlannedItem({ ...arrows, crafts }, planner));
    expect(shown.enhancements.map((entry) => entry.notAdded)).toEqual([
      [],
      ['Made for another kind of item, so nothing is added.'],
      ['Cannot be applied to a quiver.'],
    ]);
    expect(itemEnhancementTarget('shield', { type: 'planned', name: 'Arrows', item: arrows }, lookups).corruptionSlot).toBe('quiver');
  });

  it('leave the added level requirement out once it was removed with Maple Leaves (mapled)', () => {
    const anointment = enhance.anointmentOutcomes.find((outcome) => outcome.pool === 'glov')?.roll ?? 0;
    const crafts: CraftAnnotation[] = [
      { kind: 'anointment', itemType: 'glov', roll: anointment },
      { kind: 'meld', material: 'grb', uses: 6 },
      { kind: 'meld', material: 'grb', uses: 6, as: 'boots' },
      { kind: 'dstone', material: 'ppp', uses: 2 },
    ];
    const gloves: PlannedItem = { v: 1, base: 'xvg', rolledAs: 'zvb', q: 'rare', ilvl: 99, affixes: [], crafts };
    const sharkskin = bundles.bases.bases.find((base) => base.code === 'xvg');
    if (sharkskin === undefined) throw new Error('xvg');
    const check = { craftLookups: lookups, typeByCode: planner.typeByCode, bases: bundles.bases.bases };
    const problems = (item: PlannedItem) => itemProblems(item, sharkskin, bundles.affixes.affixes, bundles.types.types, undefined, check);

    // not mapled: 25 + 12 × 4 (the meld counter stops at 10), and the boots meld was made before the item became gloves again
    expect(renderPlannedItem(gloves, planner).base).toContain('Required Level: 73');
    // the boots meld is no problem: only the Required Level shown is too high, the preview says so once
    expect(problems(gloves)).toEqual([]);
    const hint =
      'A meld made as Boots means the item was transformed after it, which needs its added level requirement removed first: tick Maple Leaves to leave it out of the Required Level.';
    expect(renderPlannedItem(gloves, planner).notes.filter((note) => note === hint)).toHaveLength(1);
    expect(renderPlannedItem(gloves, planner).notes).not.toContain(TRANSFORM_LEVEL_NOTE);
    const target = baseEnhancementTarget(sharkskin, planner.typeByCode, lookups, { transformed: true });
    if (target === undefined) throw new Error('no target');
    expect(enhancementLevelReq(crafts, { target, quality: 'rare' }, lookups)).toBe(48);

    // mapled: the base's own 25, the same on a build card, the lines say it was removed
    const mapled: PlannedItem = { ...gloves, mapled: true };
    const shown = renderPlannedItem(mapled, planner);
    expect(shown.base).toContain('Required Level: 25');
    expect(shown.addedUp.lines.some((line) => line.includes('Level Required'))).toBe(false);
    expect(shown.enhancements[1]?.lines.some((line) => line.includes('Level Required'))).toBe(false);
    expect(shown.enhancements[1]?.notAdded).toContain('+24 Level Required: removed with Maple Leaves.');
    expect(shown.notes).toContain(TRANSFORM_MAPLED_NOTE);
    expect(shown.notes).not.toContain(hint);
    expect(problems(mapled)).toEqual([]);
    const view = plannedCardView({ ...gloves, crafts: undefined, mapled: true }, crafts, plannerTextDataOf(bundles), lookups);
    expect(renderPlannedItem(view.item, view.data)).toEqual(shown);

    // in a build: the ref's item has neither crafts nor mapled (plannedRef strips both); the slot's crafts and flag
    // give the same card: 73 without the flag, 25 with it
    const ref = plannedRef(mapled, 'Sharkskin Gloves');
    expect(ref.item).not.toHaveProperty('mapled');
    expect(ref.item).not.toHaveProperty('crafts');
    const slotCard = (flag: boolean) => {
      const slotView = plannedCardView(ref.item, crafts, plannerTextDataOf(bundles), lookups, flag);
      return renderPlannedItem(slotView.item, slotView.data);
    };
    expect(slotCard(false).base).toContain('Required Level: 73');
    expect(slotCard(true).base).toContain('Required Level: 25');
    expect(slotCard(true)).toEqual(shown);
  });

  it('add both anointments of a sword with the second one (Sanctimonious) and title it', () => {
    const outcomes = enhance.anointmentOutcomes.filter((outcome) => outcome.pool === 'swor');
    const fury = outcomes.find((outcome) => outcome.label === 'of Fury');
    const other = outcomes.find((outcome) => outcome !== fury && outcome.mods.some((mod) => mod.stats !== undefined));
    if (fury === undefined || other === undefined) throw new Error('no sword anointments');
    const two: CraftAnnotation[] = [
      { kind: 'anointment', itemType: 'swor', roll: fury.roll },
      { kind: 'anointment', itemType: 'swor', roll: other.roll },
    ];
    const shown = card(two);
    expect(shown).toEqual(renderPlannedItem({ ...BLADE, crafts: two }, planner));
    expect(shown.enhancements.map((entry) => entry.title)).toEqual([
      `Anointment · ${fury.label ?? ''}`,
      `Second anointment · ${other.label ?? ''}`,
    ]);
    expect(shown.enhancements[1]?.note).toBe('A second anointment needs the Blacksmith perk Sanctimonious.');
    expect(shown.enhancements.every((entry) => entry.lines.length > 0 && !entry.stale)).toBe(true);
    expect(shown.addedUp.sources).toEqual(expect.arrayContaining([expect.stringMatching(/^Second anointment /)]));
    // a third adds nothing and says why
    const three = card([...two, { kind: 'anointment', itemType: 'swor', roll: fury.roll }]);
    expect(three.enhancements[2]?.notAdded).toEqual(['An item can be anointed twice at most, so nothing is added.']);
    const blade = bundles.bases.bases.find((base) => base.code === BLADE.base);
    const check = { craftLookups: lookups, typeByCode: planner.typeByCode };
    const problems = (crafts: CraftAnnotation[]) =>
      itemProblems({ ...BLADE, crafts }, blade, bundles.affixes.affixes, bundles.types.types, undefined, check);
    expect(problems(two)).toEqual([]);
    expect(problems([...two, ...two.slice(0, 1)])).toEqual(['Anointment: an item can be anointed twice at most, so nothing is added.']);
  });
});
