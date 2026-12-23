import { describe, expect, it } from 'vitest';
import { StashParseError, UnsupportedStashError } from './errors.ts';
import { detectStash, ESR_EXTENDED_VERSION, parseStash, SECTION_HEADER_BYTES } from './parseStash.ts';
import { createStashData } from './stashData.ts';
import { BitWriter, writeItem, type TestItem } from './testItems.ts';

const data = createStashData({
  stats: [],
  items: [['01c', 0, 1, 1]],
});

function section(version: number, tabType: number, body: Uint8Array): Uint8Array {
  const bytes = new Uint8Array(SECTION_HEADER_BYTES + body.length);
  const view = new DataView(bytes.buffer);
  view.setUint32(0, 0xaa55aa55, true);
  view.setUint32(4, 2, true);
  view.setUint32(8, version, true);
  view.setUint32(12, 1234, true);
  view.setUint16(16, bytes.length, true);
  view.setUint8(20, tabType);
  bytes.set(body, SECTION_HEADER_BYTES);
  return bytes;
}

function itemList(items: TestItem[], count = items.length): Uint8Array {
  const writer = new BitWriter().write(0x4d4a, 16).write(count, 16);
  for (const item of items) writeItem(writer, data, item);
  return writer.bytes();
}

const concat = (...parts: Uint8Array[]) => {
  const out = new Uint8Array(parts.reduce((n, part) => n + part.length, 0));
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.length;
  }
  return out;
};

describe('detectStash', () => {
  it('tells the ESR extended stash from the legacy and retail ones', () => {
    expect(ESR_EXTENDED_VERSION).toBe(0x44520006);
    expect(detectStash(section(0x44520005, 0, new Uint8Array(4)))).toEqual({ kind: 'esr-extended', version: 0x44520005 });
    expect(detectStash(section(0x44520006, 0, new Uint8Array(4)))).toEqual({ kind: 'esr-extended', version: 0x44520006 });
    expect(detectStash(section(0x63, 0, new Uint8Array(4)))).toEqual({ kind: 'legacy', version: 0x63 });
    expect(detectStash(section(0x69, 0, new Uint8Array(4))).kind).toBe('retail');
    expect(detectStash(section(0x44520004, 0, new Uint8Array(4))).kind).toBe('loader-unknown');
    expect(detectStash(section(0x44520007, 0, new Uint8Array(4))).kind).toBe('loader-unknown');
    expect(detectStash(new Uint8Array(100)).kind).toBe('not-a-stash');
  });
});

describe('parseStash', () => {
  it('reads pages, an empty page and a chronicle tab', () => {
    const chronicle = new Uint8Array(20 + 10);
    new DataView(chronicle.buffer).setUint32(0, 0xc0eaedc0, true);
    new DataView(chronicle.buffer).setUint16(6, 1, true);
    const stash = parseStash(
      concat(
        section(
          ESR_EXTENDED_VERSION,
          0,
          itemList([
            { code: '01c', x: 2, y: 5 },
            { code: '01c', compact: true, x: 3 },
          ])
        ),
        section(ESR_EXTENDED_VERSION, 0, itemList([])),
        section(ESR_EXTENDED_VERSION, 2, chronicle)
      ),
      data
    );
    expect(stash.sections.map((s) => [s.index, s.tabType, s.items.length])).toEqual([
      [0, 'normal', 2],
      [1, 'normal', 0],
      [2, 'chronicle', 0],
    ]);
    expect(stash.sections[0]?.gold).toBe(1234);
    expect(stash.sections[0]?.items.map((item) => [item.code, item.x, item.y, item.compact])).toEqual([
      ['01c', 2, 5, false],
      ['01c', 3, 0, true],
    ]);
    expect(stash.sections[2]?.chronicle).toEqual({ sets: 1, uniques: 0, runewords: 0 });
  });

  it('rejects the legacy stash', () => {
    expect(() => parseStash(section(0x63, 0, itemList([])), data)).toThrow(UnsupportedStashError);
  });

  it.each([5, 6])('reads a revision %i stash: pages and a materials tab whose stacks carry their size', (revision) => {
    const version = 0x44520000 + revision;
    const stash = parseStash(
      concat(
        section(version, 0, itemList([{ code: '01c', x: 2, y: 5, revision }])),
        section(
          version,
          1,
          itemList([
            { code: '01c', x: 15, stackSize: 2, revision },
            { code: '01c', compact: true, x: 3, stackSize: 3, revision },
          ])
        )
      ),
      data
    );
    expect(stash.version).toBe(version);
    expect(stash.sections.map((entry) => entry.tabType)).toEqual(['normal', 'advanced']);
    expect(stash.sections.flatMap((entry) => entry.items).map((item) => [item.revision, item.x, item.stackSize])).toEqual([
      [revision, 2, null],
      [revision, 15, 2],
      [revision, 3, 3],
    ]);
  });

  it('rejects a newer D2RLoader revision, naming the ones it reads', () => {
    let error: unknown;
    try {
      parseStash(section(0x44520007, 0, itemList([])), data);
    } catch (caught) {
      error = caught;
    }
    expect(error).toBeInstanceOf(UnsupportedStashError);
    expect((error as UnsupportedStashError).reason).toBe('unknown-version');
    expect((error as UnsupportedStashError).message).toBe(
      'An unknown D2RLoader save format revision (save version 0x44520007): this page reads revisions 5 and 6.'
    );
  });

  it('rejects an unknown revision on a later section and an unknown item revision inside a known section', () => {
    const later = concat(section(0x44520006, 0, itemList([])), section(0x44520007, 0, itemList([])));
    expect(() => parseStash(later, data)).toThrow(/section 1 .*unexpected save version 0x44520007/);
    const item = section(0x44520006, 0, itemList([{ code: '01c' }, { code: '01c', revision: 7 }]));
    expect(() => parseStash(item, data)).toThrow(/section 0 item 1 .*unknown item revision 7 \(revisions 5 and 6 are supported\)/);
  });

  it.each([
    ['a page', 0, 2, 'an item list header'],
    ['a Chronicle tab', 2, 6, 'the Chronicle header'],
  ])('reports %s too short for its header with the section, not a RangeError', (_label, tabType, bodyBytes, what) => {
    // Two sections, so the short one is not at the end of the file: its reads would run into the next section
    const file = concat(
      section(ESR_EXTENDED_VERSION, 0, itemList([])),
      section(ESR_EXTENDED_VERSION, tabType, new Uint8Array(bodyBytes)),
      section(ESR_EXTENDED_VERSION, 0, itemList([]))
    );
    let error: unknown;
    try {
      parseStash(file, data);
    } catch (caught) {
      error = caught;
    }
    expect(error).toBeInstanceOf(StashParseError);
    expect((error as StashParseError).details.section).toBe(1);
    expect((error as StashParseError).message).toContain(`too few for ${what}`);
  });

  it('reads a section as large as the game can write since ESR 3.4.01', () => {
    // The extra-stash-tabs plugin 1.0.1 raised the room for one page's items from 16,320 to 65,471 bytes; with the
    // 64-byte header that is 65,535, the largest value of the 16-bit section size.
    const one = itemList([{ code: '01c' }]).length - 4;
    const count = Math.floor((65471 - 4) / one);
    const body = itemList(Array.from({ length: count }, () => ({ code: '01c' })));
    expect(body.length).toBeGreaterThan(0x8000);
    expect(body.length).toBeLessThanOrEqual(65471);
    const stash = parseStash(concat(section(ESR_EXTENDED_VERSION, 1, body), section(ESR_EXTENDED_VERSION, 0, itemList([]))), data);
    expect(stash.sections.map((s) => [s.tabType, s.items.length, s.byteSize])).toEqual([
      ['advanced', count, SECTION_HEADER_BYTES + body.length],
      ['normal', 0, SECTION_HEADER_BYTES + 4],
    ]);
  });

  it('reports a section whose items do not end at the section end', () => {
    const body = concat(itemList([{ code: '01c' }]), new Uint8Array(3));
    let error: unknown;
    try {
      parseStash(section(ESR_EXTENDED_VERSION, 0, body), data);
    } catch (caught) {
      error = caught;
    }
    expect(error).toBeInstanceOf(StashParseError);
    expect((error as StashParseError).details.section).toBe(0);
    expect((error as StashParseError).message).toMatch(/items end at byte/);
  });

  it('reports the section, item index and code of an item that cannot be read', () => {
    // The header claims two items but only one follows: the second read runs into zero padding
    const body = concat(itemList([{ code: '01c' }], 2), new Uint8Array(40));
    let error: unknown;
    try {
      parseStash(section(ESR_EXTENDED_VERSION, 0, body), data);
    } catch (caught) {
      error = caught;
    }
    expect(error).toBeInstanceOf(StashParseError);
    expect((error as StashParseError).details).toMatchObject({ section: 0, item: 1, path: 'item 1' });
    expect((error as StashParseError).details.itemBitOffset).toBeGreaterThan(SECTION_HEADER_BYTES * 8);
  });
});
