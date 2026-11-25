import { describe, expect, it } from 'vitest';
import { FILTER_URL_PARAM_KEYS } from './filterUrlParams';
import { ITEM_SORT_ORDERS, appendItemSortParam, isItemSortOrder, parseItemSortParam, sortItems, type ItemSortKeys } from './itemSort';

interface Item {
  readonly name: string;
  readonly level: number;
}

const KEYS: ItemSortKeys<Item> = { level: (item) => item.level, name: (item) => item.name };

// A page's own order: level, then name (the Runewords / Uniques order)
const PAGE_ORDER: readonly Item[] = [
  { name: 'Stealth', level: 17 },
  { name: 'steel', level: 17 },
  { name: 'Ancient', level: 30 },
  { name: 'Beast', level: 63 },
  { name: 'Enigma', level: 65 },
  { name: 'Ébène', level: 65 },
];

const names = (items: readonly Item[]) => items.map((item) => item.name);

describe('sortItems', () => {
  it('returns the page order itself for the default order', () => {
    expect(sortItems(PAGE_ORDER, 'level', 'level', KEYS)).toBe(PAGE_ORDER);
    expect(sortItems(PAGE_ORDER, 'name', 'name', KEYS)).toBe(PAGE_ORDER);
  });

  it('sorts by level descending, ties keep the page order', () => {
    expect(names(sortItems(PAGE_ORDER, '-level', 'level', KEYS))).toEqual(['Enigma', 'Ébène', 'Beast', 'Ancient', 'Stealth', 'steel']);
  });

  it('sorts by level ascending when the page order is another one, ties keep the page order', () => {
    const byName = sortItems(PAGE_ORDER, 'name', 'level', KEYS);
    expect(names(sortItems(byName, 'level', 'name', KEYS))).toEqual(['Stealth', 'steel', 'Ancient', 'Beast', 'Ébène', 'Enigma']);
  });

  it('sorts by name ignoring case and accents', () => {
    expect(names(sortItems(PAGE_ORDER, 'name', 'level', KEYS))).toEqual(['Ancient', 'Beast', 'Ébène', 'Enigma', 'Stealth', 'steel']);
  });

  it('keeps same-named entries in the page order', () => {
    const page: readonly Item[] = [
      { name: 'Kashya', level: 10 },
      { name: 'Alpha', level: 20 },
      { name: 'kashya', level: 30 },
    ];
    expect(sortItems(page, 'name', 'level', KEYS).map((item) => item.level)).toEqual([20, 10, 30]);
  });

  it('does not change the input', () => {
    const copy = [...PAGE_ORDER];
    sortItems(PAGE_ORDER, '-level', 'level', KEYS);
    expect(PAGE_ORDER).toEqual(copy);
  });
});

describe('sort URL param', () => {
  it('parses the known orders and ignores anything else', () => {
    for (const order of ITEM_SORT_ORDERS) expect(parseItemSortParam(order)).toBe(order);
    expect(parseItemSortParam(null)).toBeNull();
    expect(parseItemSortParam('')).toBeNull();
    expect(parseItemSortParam('-name')).toBeNull();
    expect(parseItemSortParam('Level')).toBeNull();
  });

  it('is written only when the order is not the page default', () => {
    const params = new URLSearchParams();
    appendItemSortParam(params, 'level', 'level');
    expect(params.toString()).toBe('');

    appendItemSortParam(params, '-level', 'level');
    expect(params.get(FILTER_URL_PARAM_KEYS.SORT)).toBe('-level');

    const mythicals = new URLSearchParams();
    appendItemSortParam(mythicals, 'level', 'name');
    expect(mythicals.get(FILTER_URL_PARAM_KEYS.SORT)).toBe('level');
  });

  it('recognises orders', () => {
    expect(isItemSortOrder('name')).toBe(true);
    expect(isItemSortOrder(3)).toBe(false);
    expect(isItemSortOrder(undefined)).toBe(false);
  });
});
