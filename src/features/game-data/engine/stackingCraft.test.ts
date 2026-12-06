import { readFileSync } from 'fs';
import { resolve } from 'path';
import { describe, expect, it } from 'vitest';
import { craftLookups, enhancementTarget, renderCraft } from '@/features/builds/utils/crafts';
import type { CraftingBundle, CraftingSlot, StackingCraftRow } from './schema';
import { stackingConditionHolds, stackingCraftStats, type StackingCraftItem } from './stackingCraft';

// The committed crafting.json (ESR 3.3.04): the totals are pinned against what the builds feature's renderCraft shows.
// PINNED to ESR 3.3.04's cube rows (Dragon Stone +5 … +1 to 120% on weapons, Spider's Silk 12 / 8, Holy Symbol, Forging
// Hammer, the meld counter 20 / 10, Void Shard). When a test fails after an ESR update: compare the D-stoning page
// (/crafting) with the failing numbers; when the page shows the new value the cube rows changed, not the code: re-pin
// the numbers here (the per-use steps are in crafting.json `stacking[].bySlot.<slot>.steps`).
const crafting = JSON.parse(readFileSync(resolve(__dirname, '../../../../public/game-data/crafting.json'), 'utf8')) as CraftingBundle;
const rows = crafting.stackingRows ?? [];
const lookups = craftLookups(crafting, undefined);
const LEVEL_REQ = 92;

function stepOf(kind: 'dstone' | 'meld', material: string, slot: CraftingSlot, switchItem?: string) {
  const option = crafting.stacking.find(
    (entry) => entry.kind === kind && entry.material.code === material && entry.switchItem?.code === switchItem
  );
  const step = option?.bySlot[slot];
  if (step === undefined) throw new Error(`no ${kind} ${material} on ${slot}`);
  return step;
}

/** The value of a summed stat (0 when absent) */
const valueOf = (stats: readonly [number, number, number][], stat: number) =>
  stats.filter(([id]) => id === stat).reduce((sum, [, , value]) => sum + value, 0);

/** The first number of a rendered line ("+120% Increased Attack Speed" → 120, "All Resists +100" → 100) */
const numberIn = (line: string | undefined) => Number(/-?\d+/.exec(line ?? '')?.[0]);

/** renderCraft's lines for `uses` uses of a D-stoning / meld on a slot family */
function rendered(kind: 'dstone' | 'meld', material: string, slot: CraftingSlot, uses: number, switchItem?: string) {
  const craft =
    kind === 'dstone' ? { kind, material, uses, ...(switchItem === undefined ? {} : { switchItem }) } : { kind, material, uses };
  return renderCraft(craft, enhancementTarget(undefined, slot, lookups), lookups);
}

describe('stackingCraftStats (committed crafting.json, ESR 3.3.04)', () => {
  it('adds one use like renderCraft shows it, and stops at the cap renderCraft notes (Dragon Stone on a weapon)', () => {
    const step = stepOf('dstone', 'ppp', 'weapon');
    const ias = 93;
    // one use: "+5% Increased Attack Speed" and "+2 Level Required"
    const one = stackingCraftStats(step, rows, 1);
    const shown = rendered('dstone', 'ppp', 'weapon', 1);
    expect(valueOf(one.stats, ias)).toBe(numberIn(shown.lines[0]));
    expect(valueOf(one.stats, LEVEL_REQ)).toBe(numberIn(shown.lines.at(-1)));
    // +5 while the cap stat is at most 115: 24 uses reach 120, the cap of the note ("cap: +120% Increased Attack Speed")
    for (const uses of [10, 23, 24]) {
      const total = stackingCraftStats(step, rows, uses);
      expect(total.applied).toBe(uses);
      expect(valueOf(total.stats, ias)).toBe(Math.min(5 * uses, 120));
      expect(valueOf(total.stats, LEVEL_REQ), String(uses)).toBe(numberIn(rendered('dstone', 'ppp', 'weapon', uses).lines.at(-1)));
    }
    expect(valueOf(stackingCraftStats(step, rows, 24).stats, ias), 'Dragon Stone on a weapon no longer caps at 24 uses: re-pin').toBe(
      step.cap
    );
    expect(rendered('dstone', 'ppp', 'weapon', 24).note).toBe('per use: 5, 4, 3, 2, 1 · cap: +120% Increased Attack Speed');
    // past the cap the cube does nothing: no more bonus and no more level requirement; renderCraft says so
    const beyond = stackingCraftStats(step, rows, 30);
    expect(beyond.applied).toBe(24);
    expect(valueOf(beyond.stats, ias)).toBe(120);
    expect(valueOf(beyond.stats, LEVEL_REQ)).toBe(48);
    expect(rendered('dstone', 'ppp', 'weapon', 30)).toMatchObject({
      lines: ['+5% Increased Attack Speed', '+48 Level Required'],
      unused: 'Only 24 of the 30 uses add anything: after that no cube recipe applies to this item.',
    });
  });

  it('gives every untiered D-stoning and meld the per-use level requirement times the uses until the cap (renderCraft unchanged there)', () => {
    // renderCraft reads the level requirement off stackingCraftStats; without an item (the untiered rows) that is the
    // step's `levelReq` per use for every use that applies, so its lines read as before the rows were used. Pinned
    // exception (ESR 3.3.04): Void Shard on armour, shields and helmets, whose 16th use on switches to a second bonus
    // (Summon Physical Resist) at +4 level each; renderCraft's note says later uses add other bonuses. A new entry
    // after an ESR update: check its rows in crafting.json (`stackingRows`) and the D-stoning page, then list it here
    const exceptions = new Set(['dstone vvv on shield', 'dstone vvv on helmet', 'dstone vvv on armor']);
    const mismatches: string[] = [];
    for (const option of crafting.stacking) {
      for (const [slot, step] of Object.entries(option.bySlot)) {
        const name = `${option.kind} ${option.material.code}${option.switchItem === undefined ? '' : `+${option.switchItem.code}`} on ${slot}`;
        if (exceptions.has(name)) continue;
        const capped = stackingCraftStats(step, rows, 300).applied;
        for (let uses = 1; uses <= capped; uses++) {
          const level = valueOf(stackingCraftStats(step, rows, uses).stats, LEVEL_REQ);
          if (level !== step.levelReq * uses) mismatches.push(`${name} ×${String(uses)}: ${String(level)}`);
        }
      }
    }
    expect(mismatches, 'a stacking craft whose rows add another level requirement than levelReq per use').toEqual([]);
    const voidShard = renderCraft({ kind: 'dstone', material: 'vvv', uses: 30 }, enhancementTarget(undefined, 'armor', lookups), lookups);
    expect(voidShard.lines.at(-1)).toBe('+105 Level Required');
    expect(voidShard.note).toMatch(/later uses add other bonuses too$/);
  });

  it("takes the smaller step once the larger one no longer fits (Spider's Silk on a weapon: 40 × 12, then 12 and 8)", () => {
    const step = stepOf('dstone', 'sss', 'weapon');
    const attackRating = 119;
    expect(step.steps).toEqual([12, 8]);
    expect(valueOf(stackingCraftStats(step, rows, 40).stats, attackRating)).toBe(480);
    expect(valueOf(stackingCraftStats(step, rows, 41).stats, attackRating)).toBe(492);
    expect(valueOf(stackingCraftStats(step, rows, 42).stats, attackRating)).toBe(500);
    expect(stackingCraftStats(step, rows, 50)).toMatchObject({ applied: 42 });
    expect(numberIn(step.capLines?.[0])).toBe(500);
  });

  it('steps every stat of a multi-stat D-stoning together (Holy Symbol: demons and undead; all resists)', () => {
    const weapon = stackingCraftStats(stepOf('dstone', 'hly', 'weapon'), rows, 100);
    expect([valueOf(weapon.stats, 121), valueOf(weapon.stats, 122)]).toEqual([500, 500]);
    const armor = stepOf('dstone', 'hly', 'armor');
    // "All Resists +4": fire, lightning, cold and poison resist; 4, 3, 2, 1 while the shared cap is at most 96 … 99
    expect(stackingCraftStats(armor, rows, 1).stats).toEqual([
      [LEVEL_REQ, 0, 3],
      [39, 0, 4],
      [41, 0, 4],
      [43, 0, 4],
      [45, 0, 4],
    ]);
    const capped = stackingCraftStats(armor, rows, 100);
    expect(capped.applied).toBe(25);
    expect([39, 41, 43, 45].map((stat) => valueOf(capped.stats, stat))).toEqual([100, 100, 100, 100]);
    expect(numberIn(armor.capLines?.[0])).toBe(100);
  });

  it('never stops without a cap condition (Forging Hammer on a weapon: +12% Enhanced Damage per use)', () => {
    const total = stackingCraftStats(stepOf('dstone', 'hh2', 'weapon'), rows, 100);
    expect(total.applied).toBe(100);
    expect(valueOf(total.stats, 17)).toBe(1200);
  });

  it('shares a cap stat between crafts on one item when the caps are passed on (Forging Hammer + Key, then Blackmoor + Key)', () => {
    const strength = stackingCraftStats(stepOf('dstone', 'hh2', 'armor', 'key'), rows, 100);
    expect(strength.applied).toBe(50);
    expect(valueOf(strength.stats, 0)).toBe(200);
    // Blackmoor + Key stops once any of the strength, dexterity or energy caps reaches 199
    expect(stackingCraftStats(stepOf('dstone', 'eee', 'armor', 'key'), rows, 10, { caps: strength.caps }).applied).toBe(0);
    const fresh = stackingCraftStats(stepOf('dstone', 'eee', 'armor', 'key'), rows, 200);
    expect(fresh.applied).toBe(100);
    expect([0, 1, 2].map((stat) => valueOf(fresh.stats, stat))).toEqual([200, 200, 200]);
  });

  it('counts every gem meld on the one meld counter: 20 on a weapon, 10 elsewhere', () => {
    const ruby = stackingCraftStats(stepOf('meld', 'grb', 'weapon'), rows, 25);
    expect(ruby.applied).toBe(20);
    expect(stackingCraftStats(stepOf('meld', 'gbb', 'weapon'), rows, 5, { caps: ruby.caps }).applied).toBe(0);
    expect(stackingCraftStats(stepOf('meld', 'grb', 'armor'), rows, 15).applied).toBe(10);
    const shown = rendered('meld', 'grb', 'armor', 1);
    expect(valueOf(stackingCraftStats(stepOf('meld', 'grb', 'armor'), rows, 1).stats, LEVEL_REQ)).toBe(numberIn(shown.lines.at(-1)));
  });

  it('uses the tier and narrower-type rows when the item is known (Spider’s Silk + Key: poison mastery)', () => {
    const step = stepOf('dstone', 'sss', 'weapon', 'key');
    const usesFor = (item?: StackingCraftItem) => stackingCraftStats(step, rows, 1000, item === undefined ? {} : { item }).applied;
    const poison = 332;
    expect(step.steps).toEqual([2, 1]);
    // one-handed: +2 (renderCraft's line, the untiered row), +3 exceptional, +4 elite; two-handed +3 / +4 / +5
    expect(usesFor()).toBe(150);
    expect(usesFor({ ancestors: ['swor', 'weap'], tier: 'normal' })).toBe(150);
    expect(usesFor({ ancestors: ['swor', 'weap'], tier: 'exceptional' })).toBe(100);
    expect(usesFor({ ancestors: ['swor', 'weap'], tier: 'elite' })).toBe(75);
    expect(usesFor({ ancestors: ['spea', '2hsw', 'weap'], tier: 'normal' })).toBe(100);
    expect(usesFor({ ancestors: ['spea', '2hsw', 'weap'], tier: 'elite' })).toBe(60);
    // a mythical base matches no tier row
    expect(usesFor({ ancestors: ['swor', 'weap'], tier: 'mythical' })).toBe(150);
    for (const tier of ['normal', 'elite'] as const) {
      expect(valueOf(stackingCraftStats(step, rows, 1000, { item: { ancestors: ['spea', '2hsw', 'weap'], tier } }).stats, poison)).toBe(
        300
      );
    }
  });

  it('follows a toggle stat the rows set and clear (Void Shard + Stamina Potion on an elite two-handed weapon: +2, +3, …)', () => {
    const step = stepOf('dstone', 'vvv', 'weapon', 'vps');
    const item = { ancestors: ['spea', '2hsw', 'weap'], tier: 'elite' } as const;
    const fire = 329;
    expect([1, 2, 3, 4].map((uses) => valueOf(stackingCraftStats(step, rows, uses, { item }).stats, fire))).toEqual([2, 5, 7, 10]);
    const capped = stackingCraftStats(step, rows, 1000, { item });
    expect(valueOf(capped.stats, fire)).toBe(300);
    expect(capped.applied).toBe(120);
  });

  it('reads the cube ops', () => {
    const caps = { 5: 10 };
    expect([3, 15, 16, 17, 18, 1].map((op) => stackingConditionHolds([5, op, 10], caps))).toEqual([true, true, true, false, true, false]);
    expect(stackingConditionHolds([6, 18, 0], caps)).toBe(true);
  });

  it('ignores a missing row index and stops on a blocker', () => {
    const own: StackingCraftRow[] = [
      { if: [1, 15, 2], stop: true },
      { stats: [[7, 0, 1]], raises: [[1, 1]] },
    ];
    expect(stackingCraftStats({ rows: [9, 0, 1] }, own, 10)).toEqual({ stats: [[7, 0, 2]], text: [], applied: 2, caps: { 1: 2 } });
  });
});
