import { describe, expect, it } from 'vitest';
import {
  P_MECHANIC,
  P_SHARP,
  pick,
  planned,
  RULES,
  RW_FOUR,
  RW_GEM,
  RW_JEWEL,
  RW_STEEL,
  S_MIGHT,
  SWORD,
} from '@/features/item-planner/engine/plannerRules.mock';
import type { CraftAnnotation, RunewordItemRef } from '../buildData';
import { withBase, withSocketed } from './itemChoices';
import { magicBaseOffer, magicBaseProblems, magicBaseRemovedMessage, newMagicBase, withMagicBase } from './magicBaseChoice';
import { MAGIC_BLADE, SPIRIT_IN_BLADE } from './plannedItems.mock';

const CORRUPTION: CraftAnnotation = { kind: 'corruption', slot: 'weapon', roll: 1 } as unknown as CraftAnnotation;

describe('withMagicBase', () => {
  it('sets the magic base as the last key, without crafts or a runeword of its own, and removes it', () => {
    const ref: RunewordItemRef = { ...SPIRIT_IN_BLADE, socketed: ['Jewel'] };
    const withIt = withMagicBase(ref, { ...MAGIC_BLADE, crafts: [CORRUPTION], rw: { key: 'Runeword1', name: 'Steel', rolls: [] } });
    expect(Object.keys(withIt)).toEqual(['type', 'name', 'variant', 'snapshot', 'base', 'socketed', 'magicBase']);
    expect(withIt.magicBase).toEqual(MAGIC_BLADE);
    // the runeword's own choices are untouched
    expect(withIt.base).toBe(ref.base);
    expect(withIt.socketed).toBe(ref.socketed);
    expect(withIt.snapshot).toBe(ref.snapshot);
    expect(withMagicBase(withIt, undefined)).toEqual(ref);
    // replacing keeps it last
    expect(Object.keys(withMagicBase({ ...withIt, magicBase: MAGIC_BLADE }, MAGIC_BLADE)).at(-1)).toBe('magicBase');
  });
});

describe('withBase / withSocketed with a magic base', () => {
  const ref = withMagicBase(SPIRIT_IN_BLADE, MAGIC_BLADE);

  it('keeps the magic base on the same base code, last', () => {
    const same = withBase(ref, { code: 'bld', name: 'Blade' });
    expect(same.magicBase).toEqual(MAGIC_BLADE);
    expect(Object.keys(same).at(-1)).toBe('magicBase');
    expect(Object.keys(withSocketed(ref, ['Jewel'])).at(-1)).toBe('magicBase');
    expect(Object.keys(withSocketed(withSocketed(ref, ['Jewel']), [])).at(-1)).toBe('magicBase');
  });

  it('removes it with another base or no base, and says so', () => {
    const other = withBase(ref, { code: 'crs', name: 'Crystal Sword' });
    expect(other).not.toHaveProperty('magicBase');
    expect(other.base).toEqual({ code: 'crs', name: 'Crystal Sword' });
    expect(magicBaseRemovedMessage(ref, other)).toBe(
      'Removed the magic item Spirit was made in (a magic Blade): the base is now Crystal Sword, plan it again on that base.'
    );
    const none = withBase(ref, undefined);
    expect(none).not.toHaveProperty('magicBase');
    expect(magicBaseRemovedMessage(ref, none)).toBe(
      'Removed the magic item Spirit was made in (a magic Blade): a magic item needs the runeword’s base.'
    );
  });

  it('has no message when nothing was removed', () => {
    expect(magicBaseRemovedMessage(ref, withBase(ref, { code: 'bld', name: 'Blade' }))).toBeNull();
    expect(magicBaseRemovedMessage(SPIRIT_IN_BLADE, withBase(SPIRIT_IN_BLADE, undefined))).toBeNull();
  });
});

describe('magicBaseOffer', () => {
  it('needs a chosen base first', () => {
    expect(magicBaseOffer({}, RW_STEEL.rows)).toBe('no-base');
  });

  it('is refused when every row for the base has a gem, offered otherwise (unknown rows too)', () => {
    const base = { code: 'swd', name: 'Sword' };
    expect(magicBaseOffer({ base }, RW_GEM.rows)).toBe('gem');
    expect(magicBaseOffer({ base }, [...RW_GEM.rows, ...RW_STEEL.rows])).toBe('ok');
    expect(magicBaseOffer({ base }, RW_STEEL.rows)).toBe('ok');
    expect(magicBaseOffer({ base }, [])).toBe('ok');
  });
});

describe('newMagicBase', () => {
  it('starts a magic item on the base at the planner defaults', () => {
    expect(newMagicBase('swd', RULES)).toEqual({ v: 1, base: 'swd', q: 'magic', ilvl: 99, affixes: [] });
  });

  it('is null for a code that is no planner base', () => {
    expect(newMagicBase('zzz', RULES)).toBeNull();
  });
});

describe('magicBaseProblems', () => {
  const mechanic = planned({ q: 'magic', affixes: [pick(P_MECHANIC)] });

  it('reports a Socketed affix of another count than the runeword needs', () => {
    expect(magicBaseProblems(mechanic, SWORD, RW_FOUR.rows, RULES, 'Four')).toEqual([
      'The Socketed affix sets 3 sockets, but Four needs 4 sockets: the runeword cannot be made in this item',
    ]);
    expect(magicBaseProblems(mechanic, SWORD, [...RW_STEEL.rows, ...RW_FOUR.rows], RULES, 'Mixed')).toEqual([
      'The Socketed affix sets 3 sockets, but Mixed needs 2 or 4 sockets: the runeword cannot be made in this item',
    ]);
  });

  it('is empty when the count matches a row, without a Socketed affix, or when the rows are unknown', () => {
    expect(magicBaseProblems(mechanic, SWORD, RW_JEWEL.rows, RULES, 'Jeweled')).toEqual([]);
    expect(magicBaseProblems(planned({ q: 'magic', affixes: [pick(P_SHARP), pick(S_MIGHT)] }), SWORD, RW_FOUR.rows, RULES, 'Four')).toEqual(
      []
    );
    expect(magicBaseProblems(mechanic, SWORD, [], RULES, 'Four')).toEqual([]);
    expect(magicBaseProblems(mechanic, undefined, RW_FOUR.rows, RULES, 'Four')).toEqual([]);
  });

  it('leaves gem rows out (they cannot be made in a magic item)', () => {
    // Gemmy's only row has 2 sockets but a gem: no rune row is left to compare with
    expect(magicBaseProblems(mechanic, SWORD, RW_GEM.rows, RULES, 'Gemmy')).toEqual([]);
  });
});
