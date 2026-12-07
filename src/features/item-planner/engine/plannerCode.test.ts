import { describe, expect, it } from 'vitest';
import type { PlannedItem } from '../model/plannedItem';
import { decodePlannedItem, encodePlannedItem, PLANNED_ITEM_CODE_PREFIX, plannedItemLink } from './plannerCode';

const ITEM: PlannedItem = {
  v: 1,
  base: 'swd',
  q: 'rare',
  ilvl: 87,
  affixes: [
    { k: 'p', id: 12, name: "Jeweler's", sig: '1:x', rolls: [4] },
    { k: 's', id: 300, name: 'of the Whale', sig: '1:x', rolls: [-25, 100] },
  ],
  sockets: 2,
  socketed: ['r01'],
  name: 'Doom Edge',
};

const encodeJson = (value: unknown) => {
  const bytes = new TextEncoder().encode(JSON.stringify(value));
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return PLANNED_ITEM_CODE_PREFIX + btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};

describe('plannerCode', () => {
  it('round trips an item', () => {
    const code = encodePlannedItem(ITEM);
    expect(code.startsWith('ESRI1-')).toBe(true);
    expect(code).toMatch(/^ESRI1-[A-Za-z0-9_-]+$/);
    expect(decodePlannedItem(code)).toEqual({ ok: true, item: ITEM });
  });

  it('round trips non-ASCII names', () => {
    const item = { ...ITEM, name: 'Ünïcødé 剣 ✦ 🗡' };
    expect(decodePlannedItem(encodePlannedItem(item))).toEqual({ ok: true, item });
  });

  it('trims whitespace around the code', () => {
    expect(decodePlannedItem(`  \n${encodePlannedItem(ITEM)}\t `)).toEqual({ ok: true, item: ITEM });
  });

  it('accepts a pasted link', () => {
    const code = encodePlannedItem(ITEM);
    expect(plannedItemLink(ITEM)).toBe(`/item-planner?item=${code}`);
    expect(decodePlannedItem(`https://example.org/item-planner?item=${code}`)).toEqual({ ok: true, item: ITEM });
    expect(decodePlannedItem(` https://example.org/item-planner?x=1&item=${code}#top `)).toEqual({ ok: true, item: ITEM });
    expect(decodePlannedItem(`/item-planner?item=${encodeURIComponent(code)}`)).toEqual({ ok: true, item: ITEM });
  });

  it.each([
    ['empty text', ''],
    ['no prefix', 'hello'],
    ['another prefix', 'ESRB1-abc'],
    ['a link without a code', 'https://example.org/item-planner?item='],
    ['a too long text without the prefix', 'A'.repeat(9000)],
  ])('rejects %s as format', (_, text) => {
    expect(decodePlannedItem(text)).toEqual({ ok: false, reason: 'format' });
  });

  it.each([
    ['bad base64', 'ESRI1-***'],
    ['garbage after the prefix', 'ESRI1-garbage'],
    ['an empty payload', 'ESRI1-'],
    ['a payload that is not JSON', `ESRI1-${btoa('not json')}`],
    ['a cut-off code', encodeJson(ITEM).slice(0, 30)],
    ['a too long code', `ESRI1-${'A'.repeat(9000)}`],
    ['invalid UTF-8', `ESRI1-${btoa('\xff\xfe').replace(/=+$/, '')}`],
  ])('rejects %s (the prefix is there) as damaged', (_, text) => {
    expect(decodePlannedItem(text)).toEqual({ ok: false, reason: 'damaged' });
  });

  it('reports a newer payload version or code prefix as newer', () => {
    expect(decodePlannedItem(encodeJson({ ...ITEM, v: 2 }))).toEqual({ ok: false, reason: 'newer' });
    expect(decodePlannedItem('ESRI2-abcd')).toEqual({ ok: false, reason: 'newer' });
  });

  it('reports a well-formed payload that is not an item as invalid', () => {
    expect(decodePlannedItem(encodeJson({ ...ITEM, ilvl: 0 }))).toEqual({ ok: false, reason: 'invalid' });
    expect(decodePlannedItem(encodeJson([1, 2]))).toEqual({ ok: false, reason: 'invalid' });
    expect(decodePlannedItem(encodeJson('text'))).toEqual({ ok: false, reason: 'invalid' });
  });
});
