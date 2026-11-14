import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { indexSkillCalc } from '@/features/game-data/engine/skillCalc';
import type { SkillCalcBundle } from '@/features/game-data/engine/schema';
import { peekHeadlines } from './skillPeekValues';
import { namedSkillRef, skillRefHardPoints, type SkillRef } from './skillRefs';

const calc = indexSkillCalc(
  JSON.parse(readFileSync(resolve(__dirname, '../../../../public/game-data/skillcalc.json'), 'utf-8')) as SkillCalcBundle
);

/** The peek's headline texts of a reference at a level */
function peek(ref: SkillRef, level: number): string[] {
  const record = calc.record(ref.id);
  if (record === undefined) throw new Error(`no calc record for ${ref.id}`);
  return peekHeadlines(record, calc, level, skillRefHardPoints(ref)).map((entry) => entry.text);
}

describe('the peek’s hard points', () => {
  it('item grants have none; a named skill carries its own; +levels and mentions use the default', () => {
    expect(skillRefHardPoints({ id: 'x', kind: 'chance', level: [5, 5] })).toBe(0);
    expect(skillRefHardPoints({ id: 'x', kind: 'aura', level: [5, 5] })).toBe(0);
    expect(skillRefHardPoints({ id: 'x', kind: 'charges', level: [5, 5] })).toBe(0);
    expect(skillRefHardPoints({ id: 'x', kind: 'plus', level: [5, 5] })).toBeUndefined();
    expect(skillRefHardPoints({ id: 'x', kind: 'mention', level: [1, 1] })).toBeUndefined();
    expect(skillRefHardPoints(namedSkillRef('x', 25, 20))).toBe(20);
    expect(skillRefHardPoints(namedSkillRef('x', 25, 0))).toBe(0);
    expect(skillRefHardPoints(namedSkillRef('x', 25))).toBeUndefined();
  });

  it('a character’s Critical Strike at level 25 with 20 hard points reads as the sheet counts it', () => {
    // My Character: 20 hard points + 5 from items (the sheet's passiveStats uses the hard points too)
    expect(peek(namedSkillRef('Critical Strike', 25, 20), 25)).toEqual(['Deadly Strike: +64%']);
    // An item-granted Critical Strike (oskill, no hard points) is weaker
    expect(peek(namedSkillRef('Critical Strike', 25, 0), 25)).toEqual(['Deadly Strike: +40%']);
  });

  it('a mercenary’s Battle Orders at its band level counts that level as hard points (hireling.txt = base level)', () => {
    // MercenarySkillName passes the highest band level as hard points
    expect(peek(namedSkillRef('Battle Orders', 10, 10), 10)).toEqual(['Max Life: +62%', 'Duration: 320 seconds']);
    expect(peek(namedSkillRef('Battle Orders', 10, 0), 10)).toEqual(['Max Life: +62%', 'Duration: 230 seconds']);
  });
});
