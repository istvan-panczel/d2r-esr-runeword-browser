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
import { renderPlannedItem } from '@/features/item-planner/engine/plannerItemText';
import { affixSignature } from '@/features/item-planner/engine/plannerStats';
import { plannerDataOf } from '@/features/item-planner/hooks/usePlannerData';
import type { PlannedAffix, PlannedItem } from '@/features/item-planner/model/plannedItem';
import type { CraftAnnotation } from '../buildData';
import { craftLookups, itemEnhancementTarget } from './crafts';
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
  // Pinned to ESR 3.3.04's affixes. When this throws after an ESR update, pick another legal pair whose Enhanced Damage
  // sums past 500% (the storage limit) on a Dimensional Blade and update the names / numbers here and below.
  if (affix === undefined) throw new Error(`no ${kind} "${name}" with up to ${String(edMax)}% Enhanced Damage: re-pin the test item`);
  return {
    k: kind,
    id: affix.id,
    name: affix.name,
    sig: affixSignature(affix, bundles.affixes.affixes),
    rolls: affix.mods.map((mod) => mod.max),
  };
}

/** "Bloodlust Dimensional Blade of Grand Mastery": +500% and +200% Enhanced Damage, more than an item can store */
const BLADE: PlannedItem = {
  v: 1,
  base: '9cr',
  q: 'magic',
  ilvl: 99,
  affixes: [pick('p', 'Bloodlust', 500), pick('s', 'of Grand Mastery', 200)],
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
    // Pinned to ESR 3.3.04 (Dimensional Blade 15 to 37, Enhanced Damage held at 500%: ×6): after an ESR update that changes the
    // base or the affixes, read the planner page's numbers for this item and re-pin them here
    expect(shown.base, 'the Dimensional Blade or its affixes changed: re-pin the damage from the Item Planner').toContain(
      'One-Hand Damage: 90 to 222'
    );
    expect(shown.storage.join(' ')).toMatch(/\+500% Enhanced Damage, the most an item can store/);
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
    // 6 + 4 melds reach the counter (10 on a non-weapon); +4 level requirement per meld and D-stone use
    expect(shown.enhancements[4]?.notAdded).toContain('Only 4 of the 6 uses add anything: after that no cube recipe applies to this item.');
    expect(shown.notes).toContain('Transformed: affixes rolled as a belt (Sharkskin Belt).');
    expect(shown.notes).toContain('The transform recipes need an item without added level requirement (Maple Leaves remove it).');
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
});
