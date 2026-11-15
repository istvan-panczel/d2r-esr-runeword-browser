import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { indexSkillCalc } from '@/features/game-data/engine/skillCalc';
import type { MercenariesBundle, SkillCalcBundle, SkillDetail, SkillDetailsBundle } from '@/features/game-data/engine/schema';
import { itemTextParagraphs, peekHeadlines, peekMana, peekSentence, PEEK_VALUES } from './skillPeekValues';
import { namedSkillRef, skillRefHardPoints, type SkillRef } from './skillRefs';

const calc = indexSkillCalc(
  JSON.parse(readFileSync(resolve(__dirname, '../../../../public/game-data/skillcalc.json'), 'utf-8')) as SkillCalcBundle
);
const details = JSON.parse(
  readFileSync(resolve(__dirname, '../../../../public/game-data/skilldetails.json'), 'utf-8')
) as SkillDetailsBundle;

function detail(id: string): SkillDetail {
  const found = details.skills.find((skill) => skill.id === id);
  if (found === undefined) throw new Error(`no skill ${id}`);
  return found;
}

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
    expect(peek(namedSkillRef('Battle Orders', 10, 10), 10)).toEqual([
      'Max Life: +62%',
      'Duration: 320 seconds',
      'Max Mana: +62%',
      'Max Stamina: +62%',
    ]);
    expect(peek(namedSkillRef('Battle Orders', 10, 0), 10)).toEqual([
      'Max Life: +62%',
      'Duration: 230 seconds',
      'Max Mana: +62%',
      'Max Stamina: +62%',
    ]);
  });

  it('the Mercenaries page peeks the hireling’s own copy of a skill, not the class skill of that name', () => {
    const mercenaries = JSON.parse(
      readFileSync(resolve(__dirname, '../../../../public/game-data/mercenaries.json'), 'utf-8')
    ) as MercenariesBundle;
    const slot = (type: string, name: string) =>
      mercenaries.hirelings
        .find((hireling) => hireling.name === 'Eastern Sorcerer')
        ?.types.find((entry) => entry.name === type)
        ?.variants.flatMap((variant) => variant.skills)
        .find((skill) => skill.name === name);
    // hireling.txt gives the Cold sorcerer "Whirlpool Hireling": aurastatcalc1 -lvl/2, not the Druid skill's -10-lvl/2
    const whirlpool = slot('Cold', 'Whirlpool');
    expect(whirlpool?.id).toBe('Whirlpool Hireling');
    const top = Math.max(...(whirlpool?.levels ?? []));
    expect(top).toBe(28);
    expect(peek(namedSkillRef('Whirlpool Hireling', top, top), top)).toContain('Enemy Cold Resist: -14%');
    expect(peek(namedSkillRef('Whirlpool', top, top), top)).toContain('Enemy Cold Resist: -24%');
    expect(slot('Lightning', 'Conduit')?.id).toBe('Conduit Hireling');
  });
});

describe('the peek content (richer but compact)', () => {
  it('shows up to four headline values, damage first', () => {
    expect(PEEK_VALUES).toBe(4);
    expect(peek({ id: 'Fire Ball', kind: 'mention', level: [1, 1] }, 20)).toEqual([
      'Fire Damage: 80-128',
      'Radius: 5.3 yards',
      'Enemy Fire Resist: -20%',
    ]);
    expect(peek({ id: 'Battle Orders', kind: 'chance', level: [10, 10] }, 10)).toHaveLength(4);
  });

  it('falls back to the per-level facts for a skill without tooltip lines, nothing uncertain', () => {
    expect(peek({ id: 'Fire Mastery', kind: 'plus', level: [20, 20] }, 20)).toEqual(['+60% to Fire Spell Damage']);
    // The approximate damage facts are gone: the proc's peek shows no value
    expect(peek({ id: 'Fire Surge', kind: 'chance', level: [20, 20] }, 20)).toEqual([]);
  });

  it("reads the mana cost from the calculator's Mana Cost line only", () => {
    const record = calc.record('Fire Ball');
    if (record === undefined) throw new Error('no Fire Ball');
    expect(peekMana(record, calc, 20, undefined)).toEqual({ value: 14.5, perSecond: false });
    const bind = calc.record('Bind Demon');
    if (bind === undefined) throw new Error('no Bind Demon');
    // Its "Mana Cost: 9 per second" line is hidden (the text is only in strings-legacy): no mana, rather than a wrong one
    expect(peekMana(bind, calc, 20, undefined)).toBeNull();
    const mastery = calc.record('Fire Mastery');
    if (mastery === undefined) throw new Error('no Fire Mastery');
    expect(peekMana(mastery, calc, 20, undefined)).toBeNull();
  });

  it("takes the first sentence of the description, else the information page's, else the item text's", () => {
    expect(peekSentence(detail('Whirlwind'))).toBe('A whirling dance of death that cuts a path through the legions of your enemies.');
    expect(peekSentence(detail('Fire Surge'))).toBe('A small area of effect instant spell damage skill.');
    expect(peekSentence(detail('Blizzard Cannon'))).toBe(
      'Blizzard Cannon is a special attack that launches a fast missile which deals 150% weapon damage as Cold Damage and can hit for multiple times.'
    );
    expect(peekSentence(detail('Fire Mastery'))).toBeNull();
  });

  it('shows each headline text once (Valkyrie has its Defense line twice)', () => {
    const texts = peek({ id: 'Valkyrie', kind: 'mention', level: [1, 1] }, 20);
    expect(texts.filter((text) => text.startsWith('Defense'))).toEqual(['Defense: 5664']);
    expect(new Set(texts).size).toBe(texts.length);
  });

  it('joins an item text line that ends in a number or % onto the next', () => {
    expect(itemTextParagraphs(['Each Stack of X grants 5%', 'Poison Damage for 2 seconds', 'Maximum Stacks: 40'])).toEqual([
      'Each Stack of X grants 5% Poison Damage for 2 seconds',
      'Maximum Stacks: 40',
    ]);
    expect(peekSentence(detail('Underworld Empowerment'))).toBe(
      'Each Stack of Underworld Empowerment grants 5% Poison, Magic and Physical Spell Damage for 2 seconds'
    );
  });

  it('skips a heading line and keeps item text lines apart', () => {
    // "Charge-up Skill" is the description's first line
    expect(peekSentence(detail('Fists of Fire'))).not.toBe('Charge-up Skill');
    expect(peekSentence(detail('Celestial Empowerment'))).toBe(
      "You have a small chance to summon Light's Fiery Beacons on the battlefield on hitting an enemy that grant 15% Total Physical Attack Damage and 15% Maximum Life when you pick them up"
    );
  });
});
