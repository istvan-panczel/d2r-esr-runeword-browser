import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { resolve } from 'path';
import type { HtmUniqueItem } from '@/core/db';
import { parseHtmUniqueItems } from './htmUniqueItemsParser';

// ─── Fixtures ────────────────────────────────────────────────────────────────

const weaponsHtml = readFileSync(resolve(__dirname, '../../../../test-fixtures/unique_weapons.htm'), 'utf-8');
const armorsHtml = readFileSync(resolve(__dirname, '../../../../test-fixtures/unique_armors.htm'), 'utf-8');
const othersHtml = readFileSync(resolve(__dirname, '../../../../test-fixtures/unique_others.htm'), 'utf-8');

// ─── Parse all pages ─────────────────────────────────────────────────────────

const weapons = parseHtmUniqueItems(weaponsHtml, 'weapons');
const armors = parseHtmUniqueItems(armorsHtml, 'armors');
const others = parseHtmUniqueItems(othersHtml, 'other');

// ═══════════════════════════════════════════════════════════════════════════════
// SECTION 1: Parse count assertions
// ═══════════════════════════════════════════════════════════════════════════════

describe('Parse counts', () => {
  it('should parse a significant number of weapons', () => {
    expect(weapons.length).toBeGreaterThanOrEqual(300);
    console.log('[Test] Parsed weapons:', weapons.length);
  });

  it('should parse a significant number of armors', () => {
    expect(armors.length).toBeGreaterThanOrEqual(200);
    console.log('[Test] Parsed armors:', armors.length);
  });

  it('should parse a significant number of others', () => {
    expect(others.length).toBeGreaterThanOrEqual(80);
    console.log('[Test] Parsed others:', others.length);
  });

  it('should parse every item row the pages print (559 weapons, 393 armors, 113 others in ESR 3.4)', () => {
    // Counted in the page text, not through the parser's DOM reader: a row it does not find would be missing here
    const printedRows = (html: string): number => html.match(/<div class="dg-r[^"]*">/g)?.length ?? 0;
    expect(printedRows(weaponsHtml)).toBeGreaterThanOrEqual(559);
    expect(weapons).toHaveLength(printedRows(weaponsHtml));
    expect(armors).toHaveLength(printedRows(armorsHtml));
    expect(others).toHaveLength(printedRows(othersHtml));
  });

  it('combined total should be 700+', () => {
    const total = weapons.length + armors.length + others.length;
    expect(total).toBeGreaterThanOrEqual(700);
    console.log('[Test] Total HTM unique items:', total);
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// SECTION 2: Data quality - names
// ═══════════════════════════════════════════════════════════════════════════════

describe('Item names', () => {
  const allItems = [...weapons, ...armors, ...others];

  it('every item should have a non-empty name', () => {
    for (const item of allItems) {
      expect(item.name.length, `Item at index has empty name`).toBeGreaterThan(0);
    }
  });

  it('no name should contain HTML tags', () => {
    for (const item of allItems) {
      expect(item.name, `${item.name} contains HTML tags`).not.toMatch(/<[^>]*>/);
    }
  });

  it('no name should have leading/trailing whitespace', () => {
    for (const item of allItems) {
      expect(item.name).toBe(item.name.trim());
    }
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// SECTION 3: Page field correctness
// ═══════════════════════════════════════════════════════════════════════════════

describe('Page field', () => {
  it('all weapons should have page "weapons"', () => {
    for (const item of weapons) {
      expect(item.page).toBe('weapons');
    }
  });

  it('all armors should have page "armors"', () => {
    for (const item of armors) {
      expect(item.page).toBe('armors');
    }
  });

  it('all others should have page "other"', () => {
    for (const item of others) {
      expect(item.page).toBe('other');
    }
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// SECTION 4: Level data
// ═══════════════════════════════════════════════════════════════════════════════

describe('Level data', () => {
  const allItems = [...weapons, ...armors, ...others];

  it('every item should have reqLevel >= 0', () => {
    for (const item of allItems) {
      expect(item.reqLevel, `${item.name}: reqLevel`).toBeGreaterThanOrEqual(0);
    }
  });

  it('every item should have itemLevel >= 0', () => {
    for (const item of allItems) {
      expect(item.itemLevel, `${item.name}: itemLevel`).toBeGreaterThanOrEqual(0);
    }
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// SECTION 5: Category extraction
// ═══════════════════════════════════════════════════════════════════════════════

describe('Categories', () => {
  it('every item should have a non-empty category', () => {
    const allItems = [...weapons, ...armors, ...others];
    for (const item of allItems) {
      expect(item.category.length, `${item.name}: empty category`).toBeGreaterThan(0);
    }
  });

  it('weapons should have weapon categories', () => {
    const categories = new Set(weapons.map((w) => w.category));
    expect(categories.has('Axe')).toBe(true);
    expect(categories.has('Sword')).toBe(true);
    expect(categories.has('Bow')).toBe(true);
    console.log('[Test] Weapon categories:', Array.from(categories).sort().join(', '));
  });

  it('armors should have armor categories', () => {
    const categories = new Set(armors.map((a) => a.category));
    expect(categories.has('Helm')).toBe(true);
    console.log('[Test] Armor categories:', Array.from(categories).sort().join(', '));
  });

  it('reads the category title without its back-to-top link ("▲")', () => {
    for (const item of [...weapons, ...armors, ...others]) {
      expect(item.category, item.name).not.toMatch(/▲/);
      expect(item.category, item.name).toBe(item.category.trim());
    }
    expect(weapons[0].category).toBe('Axe');
  });

  it('lists the claws under "Claws" (ESR 3.4; "Hand to Hand 1" and "Hand to Hand 2" before)', () => {
    const categories = new Set(weapons.map((w) => w.category));
    expect(categories.has('Claws')).toBe(true);
    expect([...categories].filter((category) => category.startsWith('Hand to Hand'))).toEqual([]);
    expect(weapons.filter((w) => w.category === 'Claws')).toHaveLength(25);
  });

  it('others should have other categories', () => {
    const categories = new Set(others.map((o) => o.category));
    expect(categories.size).toBeGreaterThan(0);
    console.log('[Test] Other categories:', Array.from(categories).sort().join(', '));
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// SECTION 6: Properties quality
// ═══════════════════════════════════════════════════════════════════════════════

describe('Properties', () => {
  const allItems = [...weapons, ...armors, ...others];

  it('most items should have at least one property', () => {
    const withProps = allItems.filter((item) => item.properties.length > 0);
    expect(withProps.length / allItems.length).toBeGreaterThan(0.95);
  });

  it('no property should contain HTML tags', () => {
    for (const item of allItems) {
      for (const prop of item.properties) {
        expect(prop, `${item.name}: property contains HTML tags`).not.toMatch(/<[^>]*>/);
      }
    }
  });

  it('no property should have leading/trailing whitespace', () => {
    for (const item of allItems) {
      for (const prop of item.properties) {
        expect(prop, `${item.name}: property has whitespace`).toBe(prop.trim());
      }
    }
  });

  it('no property should contain double spaces', () => {
    for (const item of allItems) {
      for (const prop of item.properties) {
        expect(prop, `${item.name}: "${prop}" has double space`).not.toMatch(/\s{2,}/);
      }
    }
  });

  it('no property should contain HTML entities', () => {
    for (const item of allItems) {
      for (const prop of item.properties) {
        expect(prop, `${item.name}: "${prop}" has HTML entity`).not.toMatch(/&amp;|&lt;|&gt;|&quot;/);
      }
    }
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// SECTION 7: Ancient Coupon detection
// ═══════════════════════════════════════════════════════════════════════════════

describe('Ancient Coupon items', () => {
  const allItems = [...weapons, ...armors, ...others];

  it('should detect some Ancient Coupon items', () => {
    const couponItems = allItems.filter((item) => item.isAncientCoupon);
    expect(couponItems.length).toBeGreaterThan(0);
    console.log('[Test] Ancient Coupon items:', couponItems.length);
  });

  it('non-coupon items should have isAncientCoupon = false', () => {
    const nonCoupon = allItems.filter((item) => !item.isAncientCoupon);
    expect(nonCoupon.length).toBeGreaterThan(0);
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// SECTION 7b: Notes column (added by ESR 3.12)
// ═══════════════════════════════════════════════════════════════════════════════

describe('Notes column', () => {
  const allItems = [...weapons, ...armors, ...others];
  const withNotes = allItems.filter((item) => item.notes !== '');

  it('every item should have a string notes field', () => {
    for (const item of allItems) {
      expect(typeof item.notes, `${item.name}: notes is not a string`).toBe('string');
    }
  });

  it('keeps the weapon mastery as a property line since ESR 3.3 (the Notes cell is empty for it)', () => {
    // ESR 3.3 prints "Weapon Mastery (Blessed Edge Variant)" in the properties; 3.2 had "Weapon Mastery Applied"
    // there and "Blessed Edge Variant" in the Notes cell
    const item = weapons.find((w) => w.name === "Koth's Cudgel");
    expect(item?.properties[0]).toBe('Weapon Mastery (Blessed Edge Variant)');
    expect(item?.notes).toBe('');
  });

  it('names the mastery of every mastery unique in its property line (21 in ESR 3.4)', () => {
    const masteryLines = weapons.flatMap((item) => item.properties.filter((line) => /^Weapon Mastery \(.+\)$/.test(line)));
    // 18 in ESR 3.3.03; 3.4 added the line to Kelpie Snare, Scope of the Hawk and Demon Machine
    expect(masteryLines).toHaveLength(21);
    expect(masteryLines).toContain('Weapon Mastery (Sorceress Orb: Tripled Cooldowns)');
    expect(weapons.some((item) => item.properties.includes('Weapon Mastery Applied'))).toBe(false);
  });

  it('still reads other notes (Notes column kept in ESR 3.3)', () => {
    expect(withNotes.length / allItems.length).toBeLessThan(0.1);
    expect(withNotes.length).toBeGreaterThan(0);
    expect(withNotes.every((item) => item.page === 'other')).toBe(true);
  });

  it('items without a note should have notes === "" (not undefined)', () => {
    const item = weapons.find((w) => w.name === "Krok's Basher");
    expect(item).toBeDefined();
    expect(item?.notes).toBe('');
  });

  it('no note should contain HTML tags, entities, double spaces or edge whitespace', () => {
    for (const item of withNotes) {
      expect(item.notes, `${item.name}: note contains HTML tags`).not.toMatch(/<[^>]*>/);
      expect(item.notes, `${item.name}: note contains HTML entity`).not.toMatch(/&amp;|&lt;|&gt;|&quot;|&nbsp;/);
      expect(item.notes, `${item.name}: note has double space`).not.toMatch(/\s{2,}/);
      expect(item.notes, `${item.name}: note has edge whitespace`).toBe(item.notes.trim());
    }
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// SECTION 8: Known item verification
// ═══════════════════════════════════════════════════════════════════════════════

describe('Known items', () => {
  it("should parse Krok's Basher (first weapon)", () => {
    const item = weapons.find((w) => w.name === "Krok's Basher");
    expect(item).toBeDefined();
    expect(item!.baseItem).toBe('Hand Axe');
    expect(item!.baseItemCode).toBe('hax');
    expect(item!.page).toBe('weapons');
    expect(item!.category).toBe('Axe');
    expect(item!.itemLevel).toBe(4);
    expect(item!.reqLevel).toBe(5);
    expect(item!.properties.length).toBeGreaterThan(0);
    expect(item!.isAncientCoupon).toBe(false);
    expect(item!.gambleItem).toBe('Hand Axe');
    expect(item!.notes).toBe('');
  });

  it('should parse The Gnasher (ancient coupon weapon)', () => {
    const item = weapons.find((w) => w.name === 'The Gnasher');
    expect(item).toBeDefined();
    expect(item!.isAncientCoupon).toBe(true);
    expect(item!.baseItemCode).toBe('p01');
    expect(item!.properties.length).toBeGreaterThan(0);
  });

  it('should parse Wilting Petal (Warlock ring, added in ESR 3.2)', () => {
    const item = others.find((o) => o.name === 'Wilting Petal');
    expect(item).toBeDefined();
    expect(item!.category).toBe('War Ring');
    expect(item!.baseItem).toBe("Warlock's Sigil");
    expect(item!.baseItemCode).toBe('wrn');
    expect(item!.gambleItem).toBe("Warlock's Sigil");
    expect(item!.properties).toContain('+1 to Warlock Skills');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// SECTION 9: Data snapshot counts
// ═══════════════════════════════════════════════════════════════════════════════

describe('Data snapshot counts', () => {
  it('should report counts for tracking ESR updates', () => {
    const allItems = [...weapons, ...armors, ...others];
    const total = allItems.length;
    const couponCount = allItems.filter((i) => i.isAncientCoupon).length;
    const withGamble = allItems.filter((i) => i.gambleItem).length;
    const withNotes = allItems.filter((i) => i.notes).length;
    const allCategories = new Set(allItems.map((i) => i.category));

    console.log('[Test] HTM Unique Items snapshot:', {
      total,
      weapons: weapons.length,
      armors: armors.length,
      others: others.length,
      couponItems: couponCount,
      withGamble,
      withNotes,
      categories: allCategories.size,
    });

    expect(total).toBeGreaterThanOrEqual(700);
    expect(couponCount).toBeGreaterThan(0);
    expect(withNotes).toBeGreaterThan(0);
    expect(allCategories.size).toBeGreaterThanOrEqual(20);
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// SECTION 10: Edge cases (synthetic HTML)
// ═══════════════════════════════════════════════════════════════════════════════

/** A category grid of the ESR 3.4 unique pages with the given rows. */
function section(title: string, rows: string): string {
  return (
    '<a name="Test"></a><section class="dg dg-mid esr-uniq">' +
    `<h2 class="dg-t"><a class="esr-top-link" href="#esr-content" title="Back to top">▲</a>${title}</h2>` +
    `<div class="dg-h"><div>Name</div><div>Stats</div><div>Properties</div><div>Notes</div></div>${rows}</section>`
  );
}

interface RowParts {
  readonly name: string;
  readonly stats?: string | null;
  readonly properties?: string | null;
  readonly notes?: string | null;
  readonly rowClass?: string;
}

/** An item row: the name cell content as given, the other cells left out when null. */
function itemRow({
  name,
  stats = 'Item Level: 10<br>Required Level: 5',
  properties = '+1 to All Skills',
  notes = '',
  rowClass = 'dg-r',
}: RowParts): string {
  return (
    `<div class="${rowClass}"><div class="dg-c k"><div>${name}</div></div>` +
    (stats === null ? '' : `<div class="dg-c" data-label="Stats"><div>${stats}</div></div>`) +
    (properties === null ? '' : `<div class="dg-c w" data-label="Properties"><div class="s">${properties}</div></div>`) +
    (notes === null ? '' : `<div class="dg-c w" data-label="Notes">${notes}</div>`) +
    '</div>'
  );
}

const linkedName = (name: string, base: string, code: string): string =>
  `<b>${name}</b><br><a href="weapons.htm#${code}">${base} (${code})</a><div class="gamble">Gamble Item:<br><b>${base} (${code})</b></div>`;

describe('Edge cases', () => {
  it('should return empty array for empty HTML', () => {
    expect(parseHtmUniqueItems('', 'weapons')).toEqual([]);
  });

  it('should return empty array for HTML with no category grids', () => {
    expect(parseHtmUniqueItems('<html><body><p>No tables here</p></body></html>', 'weapons')).toEqual([]);
  });

  it('should find nothing on the table markup the pages had before ESR 3.4', () => {
    const html = `
      <table>
        <tr><td colspan="4" bgcolor="#402040"><b>TestCategory</b></td></tr>
        <tr><td>Name</td><td>Stats</td><td>Properties</td><td>Notes</td></tr>
        <tr><td><b>Valid Item<br>Base (code)</b></td><td>Item Level: 10<br>Required Level: 5</td><td>+1 to All Skills</td><td></td></tr>
      </table>`;
    expect(parseHtmUniqueItems(html, 'weapons')).toEqual([]);
  });

  it('should parse a row into the stored shape', () => {
    const html = section(
      'Axe',
      itemRow({ name: linkedName("Krok's Basher", 'Hand Axe', 'hax'), stats: 'Item Level: 4<br>Required Level: 5' })
    );
    expect(parseHtmUniqueItems(html, 'weapons')).toEqual([
      {
        name: "Krok's Basher",
        baseItem: 'Hand Axe',
        baseItemCode: 'hax',
        page: 'weapons',
        category: 'Axe',
        itemLevel: 4,
        reqLevel: 5,
        properties: ['+1 to All Skills'],
        isAncientCoupon: false,
        gambleItem: 'Hand Axe',
        notes: '',
      },
    ]);
  });

  it('should not read the header row or a row without a name cell as an item', () => {
    const html = section(
      'TestCategory',
      '<div class="dg-r"><div class="dg-c" data-label="Stats"><div>Item Level: 1</div></div></div>' +
        itemRow({ name: linkedName('Valid Item', 'Base', 'code') })
    );
    const items = parseHtmUniqueItems(html, 'weapons');
    expect(items).toHaveLength(1);
    expect(items[0].name).toBe('Valid Item');
  });

  it('should skip rows where name cell has no <b> tag', () => {
    const html = section('TestCategory', itemRow({ name: 'No bold tag here', stats: 'Item Level: 1', properties: '+1 to Life' }));
    expect(parseHtmUniqueItems(html, 'armors')).toHaveLength(0);
  });

  it('should skip a category without a title', () => {
    const html = section('', itemRow({ name: linkedName('Valid Item', 'Base', 'code') }));
    expect(parseHtmUniqueItems(html, 'weapons')).toEqual([]);
  });

  it('should keep the category when the title has no back-to-top link, or only its mark', () => {
    const row = itemRow({ name: linkedName('Valid Item', 'Base', 'code') });
    const plain = `<section class="dg esr-uniq"><h2 class="dg-t">  Throwing\n Axe </h2>${row}</section>`;
    const marked = `<section class="dg esr-uniq"><h2 class="dg-t">▲ Axe</h2>${row}</section>`;
    expect(parseHtmUniqueItems(plain, 'weapons').map((item) => item.category)).toEqual(['Throwing Axe']);
    expect(parseHtmUniqueItems(marked, 'weapons').map((item) => item.category)).toEqual(['Axe']);
  });

  it('should read every row of a category, the exceptional (t2) and elite (t3) tiers too', () => {
    const html = section(
      'Axe',
      itemRow({ name: linkedName('Normal', 'Hand Axe', 'hax') }) +
        itemRow({ name: linkedName('Exceptional', 'Hatchet', '9ha'), rowClass: 'dg-r t2' }) +
        itemRow({ name: linkedName('Elite', 'Tomahawk', '7ha'), rowClass: 'dg-r t3' })
    );
    expect(parseHtmUniqueItems(html, 'weapons').map((item) => [item.name, item.baseItemCode, item.category])).toEqual([
      ['Normal', 'hax', 'Axe'],
      ['Exceptional', '9ha', 'Axe'],
      ['Elite', '7ha', 'Axe'],
    ]);
  });

  it('should read a base printed without a link, and "N/A" as the gamble item', () => {
    const name =
      '<b>Yello Jello</b><br><span class="esr-muted">Large Charm (cm2)</span><div class="gamble">Gamble Item:<br><b>N/A</b></div>';
    const [item] = parseHtmUniqueItems(section('Large Charm', itemRow({ name })), 'other');
    expect([item.name, item.baseItem, item.baseItemCode, item.gambleItem, item.isAncientCoupon]).toEqual([
      'Yello Jello',
      'Large Charm',
      'cm2',
      'N/A',
      false,
    ]);
  });

  it('should read an Ancient Coupon unique: no gamble item, the coupon text is not part of the base', () => {
    const name =
      '<b>The Gnasher</b><br><a href="weapons.htm#p01">Hand Axe (p01)</a><div class="coupon">Ancient Coupon Unique<br>(Cannot be Gambled)</div>';
    const [item] = parseHtmUniqueItems(section('Axe', itemRow({ name })), 'weapons');
    expect([item.name, item.baseItem, item.baseItemCode, item.gambleItem, item.isAncientCoupon]).toEqual([
      'The Gnasher',
      'Hand Axe',
      'p01',
      '',
      true,
    ]);
  });

  it('should keep a base without a code as it is printed', () => {
    const [item] = parseHtmUniqueItems(
      section('Ring', itemRow({ name: '<b>Odd One</b><br><span class="esr-muted">Ring</span>' })),
      'other'
    );
    expect([item.baseItem, item.baseItemCode, item.gambleItem]).toEqual(['Ring', '', '']);
  });

  it('should capture the note, joining its lines', () => {
    const html = section(
      'TestCategory',
      itemRow({
        name: linkedName('Valid Item', 'Base', 'code'),
        notes: '<div class="note">  Blessed   Edge <br> Variant &amp; more </div>',
      }) + itemRow({ name: linkedName('Plain Item', 'Base', 'code'), notes: '\n          ' })
    );
    const items = parseHtmUniqueItems(html, 'weapons');
    expect(items).toHaveLength(2);
    expect(items[0].notes).toBe('Blessed Edge Variant & more');
    expect(items[1].notes).toBe('');
  });

  it('should read a row without Stats, Properties or Notes cells with zero levels, no properties and an empty note', () => {
    const html = section(
      'TestCategory',
      itemRow({ name: linkedName('Bare Item', 'Base', 'code'), stats: null, properties: null, notes: null })
    );
    const items = parseHtmUniqueItems(html, 'weapons');
    expect(items).toHaveLength(1);
    expect([items[0].itemLevel, items[0].reqLevel, items[0].properties, items[0].notes]).toEqual([0, 0, [], '']);
  });

  it('should default levels to 0 for non-numeric values', () => {
    const html = section(
      'TestCategory',
      itemRow({ name: linkedName('Test Item', 'Base', 'abc'), stats: 'Item Level: N/A<br>Required Level: ???' })
    );
    const items = parseHtmUniqueItems(html, 'other');
    expect(items).toHaveLength(1);
    expect(items[0].itemLevel).toBe(0);
    expect(items[0].reqLevel).toBe(0);
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// SECTION 11: Hard-wrapped properties
// ═══════════════════════════════════════════════════════════════════════════════

describe('Hard-wrapped properties', () => {
  const findIn = (list: readonly HtmUniqueItem[], name: string): HtmUniqueItem => {
    const item = list.find((i) => i.name === name);
    if (!item) throw new Error(`${name} not found in fixture`);
    return item;
  };

  it('Death Cleaver: a 3-line orange property becomes one entry', () => {
    expect(findIn(weapons, 'Death Cleaver').properties).toContain(
      // ESR 3.3 added "for 2 seconds"
      'On melee attack, gain 150% base attack speed. Every attack lowers your base attack speed by 10% and increases your total physical attack damage by 2% for 2 seconds. Maximum stacks: 25'
    );
  });

  it("Nord's Tenderizer: wrapped sentence is joined, the following statement stays separate", () => {
    const props = findIn(weapons, "Nord's Tenderizer").properties;
    expect(props).toContain(
      'You have a 35% chance to release icy bolts on melee attack that seek enemies, dealing 25% weapon damage as cold and return to you'
    );
    expect(props).toContain("Reduce enemies' cold resist by 0.5% on striking, up to 50%");
  });

  it("Kaija's Gown: line ending with a comma is continued", () => {
    expect(findIn(armors, "Kaija's Gown").properties).toContain(
      'While casting or channeling, you have 50% dodge, physical and magic resist and 500% mana regeneration bonus'
    );
  });

  it('no property should start with a lowercase letter (missed wrap)', () => {
    // The ESR 3.4 pages have none left: the lines 3.2–3.3 printed in reversed order (Artemis' Wrath, Fangs of the King
    // Cobra) are re-joined or fixed, and the "descfunc23 descval 2 not implemented" placeholders (Boots of Aether,
    // Wraithstep) are gone
    for (const item of [...weapons, ...armors, ...others]) {
      for (const prop of item.properties) {
        expect(prop, `${item.name}: "${prop}"`).not.toMatch(/^[a-z]/);
      }
    }
  });

  it("Artemis' Wrath: the docs hard-wrap after 'while', so the two lines are re-joined (the game string is still reversed)", () => {
    const props = findIn(weapons, "Artemis' Wrath").properties;
    expect(props.slice(0, 2)).toEqual([
      'Gain 75% total physical attack damage while running, but lose 50% while not running',
      '+(200 to 300)% Enhanced Damage',
    ]);
  });

  it('synthetic: joins wrapped lines without crossing the orange boundary', () => {
    const html = section(
      'TestCategory',
      itemRow({
        name: linkedName('Test Item', 'Base', 'tst'),
        stats: 'Item Level: 1<br>Required Level: 1',
        properties: '<FONT COLOR="ORANGE">Gain 1% damage for<br>every kill</FONT><br>enhanced stats<br>+1 to Life<br>',
      })
    );
    const [item] = parseHtmUniqueItems(html, 'weapons');
    expect(item.properties).toEqual(['Gain 1% damage for every kill', 'enhanced stats', '+1 to Life']);
  });
});
