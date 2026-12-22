/**
 * The Ancient Coupons of the owner's real ESR Modern shared stash, saved under each save format revision. Skipped
 * without the save files (test-fixtures/stash/, gitignored; see ../parser/stashFixture.integration.test.ts).
 */
import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'fs';
import { resolve } from 'path';
import type { StashBundle, TypesBundle } from '../../game-data/engine/schema.ts';
import { collectCoupons, DEFAULT_COUPONS_STATE, filterCouponRows, formatLocation, sortCouponRows } from './coupons.ts';
import { buildItemTypeIndex } from './itemTypes.ts';
import { readStash } from './readStash.ts';

const STASH_DIR = resolve(__dirname, '../../../../test-fixtures/stash');
const BUNDLE = resolve(__dirname, '../../../../public/game-data/stash.json');
const TYPES = resolve(__dirname, '../../../../public/game-data/types.json');

interface TierPins {
  /** Coupons of the tier, however they are stored */
  readonly have: number;
  /** Of them: stacks in the materials section (ESR 3.4's coupon tabs) and the coupons those stacks hold */
  readonly stacks: number;
  readonly stacked: number;
}

/** What the owner's stash held when each file was saved; the counts are facts about that file, not about the format. */
const FIXTURES: readonly {
  readonly label: string;
  readonly file: string;
  readonly total: number;
  readonly distinct: number;
  readonly wildCards: number;
  readonly belts: number;
  readonly tiers: Readonly<Record<string, TierPins>>;
}[] = [
  {
    label: 'save format revision 5, saved under ESR 3.3',
    file: 'ModernSharedStashSoftCoreV2-3.3.04.d2i',
    total: 696,
    distinct: 281,
    wildCards: 0,
    belts: 10,
    // Before ESR 3.4 a coupon could only lie on a page
    tiers: {
      Normal: { have: 404, stacks: 0, stacked: 0 },
      Exceptional: { have: 223, stacks: 0, stacked: 0 },
      Elite: { have: 69, stacks: 0, stacked: 0 },
    },
  },
  {
    label: 'save format revision 6, saved under ESR 3.4 with coupons in the three coupon tabs',
    file: 'ModernSharedStashSoftCoreV2.d2i',
    total: 870,
    distinct: 316,
    wildCards: 3,
    belts: 11,
    tiers: {
      Normal: { have: 380, stacks: 8, stacked: 8 },
      Exceptional: { have: 358, stacks: 4, stacked: 5 },
      Elite: { have: 132, stacks: 4, stacked: 4 },
    },
  },
];

describe.each(FIXTURES)('Ancient Coupons in the stash fixture ($label)', (pins) => {
  const file = resolve(STASH_DIR, pins.file);
  describe.skipIf(!existsSync(file) || !existsSync(BUNDLE) || !existsSync(TYPES))(pins.file, () => {
    const bundle = JSON.parse(readFileSync(BUNDLE, 'utf-8')) as StashBundle;
    const result = readStash(new Uint8Array(readFileSync(file)), bundle);
    if (!result.ok) throw new Error(result.error.message);
    const types = buildItemTypeIndex((JSON.parse(readFileSync(TYPES, 'utf-8')) as TypesBundle).types);
    const { rows, summary } = collectCoupons(result.stash, bundle, types);
    const search = (text: string) => filterCouponRows(rows, { ...DEFAULT_COUPONS_STATE, search: text }, types);

    it(`finds ${String(pins.total)} coupons of ${String(pins.distinct)} codes, every one with a recipe`, () => {
      expect(summary.total).toBe(pins.total);
      expect(summary.distinct).toBe(pins.distinct);
      expect(summary.wildCards).toBe(pins.wildCards);
      expect(summary.blanks).toBe(0);
      for (const row of rows) expect(row.need, row.code).toBeGreaterThan(0);
      const top = sortCouponRows(rows, 'status', 'asc').slice(0, 5);
      console.log(
        `Stash fixture coupons (${pins.file}): ${String(summary.craftable)} craftable (${String(summary.crafts)} crafts), ` +
          `${String(summary.wildCards)} Wild Cards; top: ` +
          top
            .map((row) => `${row.unique.name} ${String(row.have)}/${String(row.need)} @ ${row.locations.map(formatLocation).join('; ')}`)
            .join(' | ')
      );
    });

    it('counts a coupon on a page as one and a stack of the materials section by its stack size, per tier', () => {
      const stackSizes = new Map<string, number[]>();
      for (const section of result.stash.sections.filter((entry) => entry.tabType === 'advanced')) {
        for (const item of section.items) stackSizes.set(item.code, [...(stackSizes.get(item.code) ?? []), item.stackSize ?? 0]);
      }
      const tiers: Record<string, TierPins> = {};
      for (const row of rows) {
        const onPages = row.locations.filter((location) => location.tabType === 'normal').length;
        const stacks = row.locations.length - onPages;
        // One location per page coupon and one per stack; the stack sizes come straight from the file
        expect(stackSizes.get(row.code) ?? [], row.code).toHaveLength(stacks);
        expect(row.have, row.code).toBe(onPages + (stackSizes.get(row.code) ?? []).reduce((sum, size) => sum + size, 0));
        const tier = tiers[row.tierLabel] ?? { have: 0, stacks: 0, stacked: 0 };
        tiers[row.tierLabel] = { have: tier.have + row.have, stacks: tier.stacks + stacks, stacked: tier.stacked + row.have - onPages };
      }
      console.log(`Stash fixture coupons (${pins.file}) by tier: ${JSON.stringify(tiers)}`);
      expect(tiers).toEqual(pins.tiers);
    });

    it('finds every belt coupon by item type, whatever the base is called, and "sash" only the sashes', () => {
      const belts = rows.filter((row) => row.base?.type !== undefined && types.byCode.get(row.base.type)?.ancestors.includes('belt'));
      const found = search('belt');
      console.log(`Stash fixture belt coupons: ${found.map((row) => `${row.unique.name} (${row.base?.name ?? '?'})`).join(', ')}`);
      expect(belts.length).toBeGreaterThan(0);
      expect(found.map((row) => row.code).sort()).toEqual(belts.map((row) => row.code).sort());
      expect(found).toHaveLength(pins.belts);
      expect(found.some((row) => !(row.base?.name ?? '').toLowerCase().includes('belt'))).toBe(true);
      // "sash" is no type name, so it matches as text: the Sash and the Demonhide Sash, not the other belts
      const sashes = search('sash');
      expect(sashes.map((row) => row.base?.name).sort()).toEqual(['Demonhide Sash', 'Sash']);
    });

    it('finds rings by type and not the Ring Mail armor', () => {
      for (const row of search('ring')) expect(row.typeCodes, row.unique.name).toContain('ring');
      for (const row of search('helmet')) expect(row.typeCodes, row.unique.name).toContain('helm');
    });
  });
});
