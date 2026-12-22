/**
 * Walks every item of the owner's real ESR Modern shared stash with the committed stash.json, once per save format
 * revision: ModernSharedStashSoftCoreV2.d2i is the current one (revision 6, saved under ESR 3.4 with coupons in the
 * three coupon tabs), ModernSharedStashSoftCoreV2-3.3.04.d2i the same stash saved a few weeks earlier under revision 5.
 * Each is skipped without its file: copy ModernSharedStashSoftCoreV2.d2i (and optionally the legacy
 * SharedStashSoftCoreV2.d2i) from "Saved Games/Diablo II Resurrected/mods/Eastern_Sun_Resurrected" into
 * test-fixtures/stash/ (gitignored, never committed: it is a personal save). The pinned counts describe those two
 * files; a newer save needs new ones.
 */
import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'fs';
import { resolve } from 'path';
import { parseTsv, type TsvTable } from '../../game-data/build/tsv.ts';
import type { StashBundle, StashNamesBundle } from '../../game-data/engine/schema.ts';
import { UnsupportedStashError } from './errors.ts';
import { parseStash, SECTION_HEADER_BYTES } from './parseStash.ts';
import { createStashData } from './stashData.ts';
import type { StashItem } from './types.ts';

const FIXTURE_DIR = resolve(__dirname, '../../../../test-fixtures/stash');
/** Structural facts of the two saves (counts only) */
const FIXTURES = [
  {
    file: 'ModernSharedStashSoftCoreV2-3.3.04.d2i',
    revision: 5,
    version: 0x44520005,
    items: 3136,
    materialStacks: 260,
    // Before ESR 3.4 coupons did not stack in the advanced stash
    couponStacks: {},
  },
  {
    file: 'ModernSharedStashSoftCoreV2.d2i',
    revision: 6,
    version: 0x44520006,
    items: 3869,
    materialStacks: 301,
    // [stacks, coupons] per coupon item type: the Normal / Exceptional / Elite Coupons tabs
    couponStacks: { cpn1: [8, 8], cpn2: [4, 5], cpn3: [4, 4] },
  },
] as const;
const LEGACY = resolve(FIXTURE_DIR, 'SharedStashSoftCoreV2.d2i');
const BUNDLE = resolve(__dirname, '../../../../public/game-data/stash.json');
const EXCEL = resolve(
  __dirname,
  '../../../../',
  process.env.ESR_SOURCE_DIR ?? '../Eastern_Sun_Resurrected',
  'Eastern_Sun_Resurrected.mpq/data/global/excel'
);

const readBytes = (path: string) => new Uint8Array(readFileSync(path));

describe.each(FIXTURES)('ESR Modern shared stash fixture, save format revision $revision', (fixture) => {
  const MODERN = resolve(FIXTURE_DIR, fixture.file);
  describe.skipIf(!existsSync(MODERN) || !existsSync(BUNDLE))(fixture.file, () => {
    const bundle = JSON.parse(readFileSync(BUNDLE, 'utf-8')) as StashBundle;
    const bytes = readBytes(MODERN);
    const stash = parseStash(bytes, createStashData(bundle));
    const flat = (items: readonly StashItem[]): StashItem[] => items.flatMap((item) => [item, ...flat(item.socketed)]);
    const all = flat(stash.sections.flatMap((section) => section.items));

    it('parses every section, each item list matching its JM count and ending at the section end', () => {
      // parseStash throws on a list that does not end exactly at its section's end; the counts come from the headers
      const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
      for (const section of stash.sections) {
        if (section.tabType === 'chronicle') continue;
        expect(section.items.length, `section ${String(section.index)}`).toBe(
          view.getUint16(section.offset + SECTION_HEADER_BYTES + 2, true)
        );
      }
      expect(stash.sections.reduce((sum, section) => sum + section.byteSize, 0)).toBe(bytes.length);
      const counts = { normal: 0, advanced: 0, chronicle: 0 };
      for (const section of stash.sections) counts[section.tabType]++;
      console.log(
        `Stash fixture: ${String(stash.sections.length)} sections ${JSON.stringify(counts)}, ` +
          `${String(flat(stash.sections.flatMap((section) => section.items)).length)} items incl. socketed`
      );
      expect(counts.chronicle).toBe(1);
      expect(counts.advanced).toBe(1);
      expect(counts.normal).toBe(1000);
      expect(all).toHaveLength(fixture.items);
    });

    it('carries the revision in every section header and on every item, and no page identity block', () => {
      const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
      expect(stash.version).toBe(fixture.version);
      expect(new Set(stash.sections.map((section) => view.getUint32(section.offset + 8, true)))).toEqual(new Set([fixture.version]));
      expect(new Set(all.map((item) => item.revision))).toEqual(new Set([fixture.revision]));
      // The 32-byte block of revision 6 was only ever seen on a character's Charm Inventory items
      expect(all.filter((item) => item.pageIdentity !== null)).toEqual([]);
    });

    it('keeps every stack of the advanced stash, the coupon tabs included, in the one advanced section', () => {
      const [materials] = stash.sections.filter((section) => section.tabType === 'advanced');
      expect(materials?.index).toBe(1000);
      const stacks = materials?.items ?? [];
      expect(stacks).toHaveLength(fixture.materialStacks);
      // One stack per code, each with a stack size (0 for a stack that was emptied), none with something socketed
      expect(new Set(stacks.map((item) => item.code)).size).toBe(stacks.length);
      expect(stacks.filter((item) => item.stackSize === null || item.socketed.length > 0)).toEqual([]);
      const couponTypes = new Map(bundle.coupons.filter((coupon) => coupon.wildCard !== true).map((coupon) => [coupon.code, coupon.type]));
      const couponStacks: Record<string, [number, number]> = {};
      for (const item of stacks) {
        const type = couponTypes.get(item.code);
        if (type === undefined) continue;
        const [count, size] = couponStacks[type] ?? [0, 0];
        couponStacks[type] = [count + 1, size + (item.stackSize ?? 0)];
        // The count of a coupon stack is its stack size alone: the cell does not repeat it, as it does for the other tabs
        expect([item.x, item.y], item.code).toEqual([15, 0]);
      }
      expect(couponStacks).toEqual(fixture.couponStacks);
      for (const item of stacks.filter((entry) => !couponTypes.has(entry.code))) {
        expect(item.x + 16 * item.y, item.code).toBe(item.stackSize);
      }
      // A coupon on a page is one coupon: the stackable codes carry a stack size of 0 there
      const onPages = stash.sections.filter((section) => section.tabType === 'normal').flatMap((section) => section.items);
      expect(onPages.filter((item) => (item.stackSize ?? 0) !== 0)).toEqual([]);
    });

    it('places every page item inside the grid without overlaps', () => {
      for (const section of stash.sections.filter((entry) => entry.tabType === 'normal')) {
        const cells = new Map<string, string>();
        for (const item of section.items) {
          const where = `section ${String(section.index)} ${item.code} at ${String(item.x)},${String(item.y)}`;
          expect(item.width, where).not.toBeNull();
          const width = item.width ?? 1;
          const height = item.height ?? 1;
          expect(item.x + width, where).toBeLessThanOrEqual(bundle.grid.width);
          expect(item.y + height, where).toBeLessThanOrEqual(bundle.grid.height);
          for (let dx = 0; dx < width; dx++) {
            for (let dy = 0; dy < height; dy++) {
              const cell = `${String(item.x + dx)},${String(item.y + dy)}`;
              expect(cells.get(cell), `${where} overlaps`).toBeUndefined();
              cells.set(cell, item.code);
            }
          }
        }
      }
    });

    it('reads socketed items in socket mode and never more of them than sockets', () => {
      for (const item of flat(stash.sections.flatMap((section) => section.items))) {
        for (const child of item.socketed) expect(child.mode).toBe(6);
        expect(item.socketed.length).toBeLessThanOrEqual(item.sockets ?? 0);
      }
    });

    it('finds the Ancient Coupons', () => {
      const coupons = new Set(bundle.coupons.filter((coupon) => coupon.wildCard !== true).map((coupon) => coupon.code));
      const found = stash.sections.flatMap((section) => section.items).filter((item) => coupons.has(item.code));
      console.log(
        `Stash fixture: ${String(found.length)} Ancient Coupons on ${String(new Set(found.map((item) => item.section)).size)} pages`
      );
      expect(found.length).toBeGreaterThan(0);
      for (const item of found) expect([item.width, item.height]).toEqual([1, 1]);
    });
  });
});

describe.each(FIXTURES)('ESR Modern shared stash fixture vs the ESR tables, save format revision $revision', (fixture) => {
  const MODERN = resolve(FIXTURE_DIR, fixture.file);
  describe.skipIf(!existsSync(MODERN) || !existsSync(BUNDLE) || !existsSync(EXCEL))(fixture.file, () => {
    const bundle = JSON.parse(readFileSync(BUNDLE, 'utf-8')) as StashBundle;
    const stash = parseStash(readBytes(MODERN), createStashData(bundle));
    const flat = (items: readonly StashItem[]): StashItem[] => items.flatMap((item) => [item, ...flat(item.socketed)]);
    const items = flat(stash.sections.flatMap((section) => section.items));
    const table = (name: string) => parseTsv(readFileSync(resolve(EXCEL, `${name}.txt`), 'utf-8'), name, { keepExpansionRows: true });
    const statIds = new Map(table('itemstatcost').rows.map((row, id) => [row.str('Stat'), id]));
    const propertyStats = new Map(
      table('properties').rows.map((row) => [
        row.str('code'),
        [1, 2, 3, 4, 5, 6, 7].flatMap((i) => statIds.get(row.str(`stat${String(i)}`)) ?? []),
      ])
    );
    /** The stat ids an affix row's mods write; [] when a mod's property picks its stats itself (damage funcs …) */
    const affixStats = (rows: TsvTable, id: number): number[] | null => {
      const row = rows.rows.at(id - 1);
      if (row === undefined) return null;
      return [1, 2, 3].flatMap((i) => propertyStats.get(row.str(`mod${String(i)}code`)) ?? []);
    };
    const prefixes = table('magicprefix');
    const suffixes = table('magicsuffix');

    it('reads magic and rare affix ids as 1-based magicprefix / magicsuffix rows that match the item stats', () => {
      let checked = 0;
      let matched = 0;
      for (const item of items.filter((entry) => entry.quality === 'magic' || entry.quality === 'rare')) {
        for (const [rows, ids] of [
          [prefixes, item.prefixIds],
          [suffixes, item.suffixIds],
        ] as const) {
          for (const id of ids.filter((entry) => entry !== 0)) {
            const stats = affixStats(rows, id);
            expect(stats, `${item.code} affix ${String(id)}`).not.toBeNull();
            if (stats === null || stats.length === 0) continue;
            checked++;
            if (stats.some((stat) => item.stats.some((own) => own.id === stat))) matched++;
          }
        }
      }
      console.log(`Stash fixture: ${String(matched)} of ${String(checked)} magic / rare affixes found in the item stats`);
      expect(checked).toBeGreaterThan(100);
      expect(matched / checked).toBeGreaterThan(0.95);
    });

    it('reads rare names as a prefix-block id then a suffix-block id, and auto affixes as automagic rows', () => {
      const rares = items.filter((item) => item.quality === 'rare');
      expect(rares.length).toBeGreaterThan(0);
      // The combined vanilla rare name table: 155 suffixes (1-155), then the prefixes (156 on)
      for (const item of rares) {
        const [first, second] = item.rareNameIds ?? [0, 0];
        expect(first, item.code).toBeGreaterThanOrEqual(156);
        expect(second, item.code).toBeGreaterThanOrEqual(1);
        expect(second, item.code).toBeLessThanOrEqual(155);
        expect(item.prefixIds).toHaveLength(3);
        expect(item.suffixIds).toHaveLength(3);
      }
      const automagic = table('automagic');
      for (const item of items.filter((entry) => entry.autoAffixId !== null)) {
        expect(automagic.rows.at((item.autoAffixId ?? 0) - 1), `${item.code} auto affix ${String(item.autoAffixId)}`).toBeDefined();
      }
    });

    it('reads defense, durability and the runeword ids of the fixture', () => {
      const armor = items.filter((item) => item.defense !== null);
      expect(armor.length).toBeGreaterThan(0);
      for (const item of armor) {
        expect(item.defense, item.code).toBeGreaterThanOrEqual(0);
        expect(item.maxDurability, item.code).not.toBeNull();
      }
      for (const item of items.filter((entry) => entry.durability !== null)) {
        expect(item.durability ?? 0, item.code).toBeLessThanOrEqual(item.maxDurability ?? 0);
      }
      const names = JSON.parse(readFileSync(BUNDLE.replace('stash.json', 'stashnames.json'), 'utf-8')) as StashNamesBundle;
      const runewordIds = new Set(names.runewords.map((entry) => entry.id));
      const runewords = items.filter((item) => item.runewordId !== null);
      expect(runewords.length).toBeGreaterThan(0);
      expect(runewords.filter((item) => !runewordIds.has(item.runewordId ?? -1)).map((item) => item.runewordId)).toEqual([]);
    });
  });
});

describe.skipIf(!existsSync(LEGACY) || !existsSync(BUNDLE))('ESR legacy shared stash fixture', () => {
  it('is rejected as the legacy stash', () => {
    const bundle = JSON.parse(readFileSync(BUNDLE, 'utf-8')) as StashBundle;
    expect(() => parseStash(readBytes(LEGACY), createStashData(bundle))).toThrow(UnsupportedStashError);
  });
});
