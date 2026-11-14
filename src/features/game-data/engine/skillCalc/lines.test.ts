import { describe, expect, it } from 'vitest';
import type { SkillCalcBundle, SkillCalcLine, SkillCalcSkill } from '../schema.ts';
import {
  BARE_CHARACTER_STATS,
  DEFAULT_DIFFICULTY,
  defaultContext,
  evaluateSkill,
  indexSkillCalc,
  itemTriggerInfo,
  maxSynergyPoints,
  oneDecimal,
  skillTable,
  summonLife,
  synergyInputs,
  tooltipOrder,
  type SkillCalcOptions,
} from './index.ts';
import { bottomUp, placeholderCount, printfMarked, splitMarked } from './text.ts';

const TEXTS = [
  'Mana Cost: %d', // 0
  'Radius: %d yard', // 1
  'Radius: %d yards', // 2
  'Fire Damage: %d-%d', // 3
  'Enemy Fire Resist: %+d%%', // 4
  '%s Receives Bonuses From:', // 5
  'Fire Ball', // 6
  '%s: %+d%% Fire Damage per Level', // 7
  'Fire Bolt', // 8
  'second line\nfirst line %d', // 9
  'Attack Rating: ', // 10
  'Cooldown: %d second', // 11
  'Cooldown: %d seconds', // 12
  'Skeleton Mastery', // 13
  ' percent', // 14
  ' to Vitality', // 15
  'Life: %d', // 16
  'Javelins per Second: %d', // 17
  'Bolt Level: %d', // 18
];

const line = (key: string, type: number, rest: Partial<SkillCalcLine> = {}): SkillCalcLine => ({ key, type, ...rest });

const FIRE_BALL: SkillCalcSkill = {
  id: 'Fire Ball',
  maxHardPoints: 20,
  synergies: ['Fire Bolt'],
  itemEffect: 1,
  lines: [
    line('desc1', 36, { a: 0, ca: 'usmc', cb: '256' }),
    line('desc2', 75, { a: 3, ca: 'enma', cb: 'exma' }),
    line('desc3', 74, { a: 4, ca: '-10-lvl/2' }),
    line('desc4', 36, { a: 1, b: 2, ca: 'clc1*2', cb: '3' }),
    line('desc5', 74, { a: 9, ca: 'lvl', blvl: true }),
    line('desc6', 5, { a: 10, ca: 'ulvl*2', ulvl: true }),
    line('dsc2-1', 36, { a: 11, b: 12, ca: '25', cb: '25' }),
    line('dsc2-2', 74, { a: 9, ca: 'clc9' }),
    line('dsc3-1', 40, { a: 5, b: 6, ca: '2' }),
    line('dsc3-2', 76, { a: 7, b: 8, ca: 'par8' }),
    line('dsc3-3', 3, { a: 10, b: 14, ca: 'lvl>1?7:7' }),
    line('dsc3-4', 4, { a: 10, b: 14, ca: '-3' }),
    line('dsc3-5', 6, { a: 15, b: 14, ca: 'par8' }),
  ],
};
/** A summon (line function 13 with monstats life per difficulty) and lines that read base stats / other skills' levels */
const GOLEM: SkillCalcSkill = {
  id: 'Golem',
  maxHardPoints: 20,
  lines: [
    line('desc1', 13, { a: 16, ca: '(lvl-1)*35', summonLife: [20, 165, 647], check: 'Summon life' }),
    line('desc2', 74, { a: 17, ca: "25/max(2,15+(stat('attackrate'.accr)-100)*lvl/300)" }),
    line('desc3', 74, { a: 18, ca: "skill('Fire Bolt'.lvl)" }),
  ],
};
const BUNDLE: SkillCalcBundle = {
  skills: [FIRE_BALL, { id: 'Proc', maxHardPoints: 0, lines: [] }, GOLEM],
  rows: [
    {
      id: 'Fire Ball',
      calc1: '6+lvl/10',
      calc9: 'math',
      Param8: 6,
      HitShift: 8,
      EMin: 10,
      EMinLev1: 2,
      EMinLev2: 4,
      EMinLev3: 6,
      EMinLev4: 8,
      EMinLev5: 10,
      EMax: 20,
      EMaxLev1: 4,
      EMaxLev2: 6,
      EMaxLev3: 8,
      EMaxLev4: 10,
      EMaxLev5: 12,
      EDmgSymPerCalc: "(skill('Fire Bolt'.blvl)*par8*(100+skill('Attack'.clc3))/100)",
      mana: 10,
      lvlmana: 1,
      manashift: 7,
    },
    { id: 'Fire Bolt', maxlvl: 20 },
    { id: 'Attack' },
    { id: 'Golem' },
  ],
  missiles: [],
  texts: TEXTS,
};
const index = indexSkillCalc(BUNDLE);

describe('text helpers', () => {
  it('prints with marked numbers and splits them back', () => {
    const marked = printfMarked('Fire Damage: %d-%d (%+d%%) %s', [10, 20, 5, 'x']);
    expect(splitMarked(marked)).toEqual({
      text: 'Fire Damage: 10-20 (+5%) x',
      values: [10, 20, 5],
      before: 'Fire Damage: ',
      span: '10-20 (+5',
      after: '%) x',
    });
    expect(splitMarked(printfMarked('%+d', [-3])).text).toBe('-3');
    expect(splitMarked('plain')).toEqual({ text: 'plain', values: [], before: 'plain', span: '', after: '' });
    expect(placeholderCount('%s: %+d%% per %d')).toBe(3);
    // the "-" flag (left-justify) prints the number as %d does (ESR's Holy Fire / Holy Freeze synergy strings)
    expect(splitMarked(printfMarked('%s: %-d%% Fire resist per level', ['Holy Fire', -5])).text).toBe(
      'Holy Fire: -5% Fire resist per level'
    );
    expect(splitMarked(printfMarked('%-d / %+d', [5, 5])).text).toBe('5 / +5');
    expect(placeholderCount('%s: %-d%% Fire resist per level')).toBe(2);
    // no flag without a conversion: "50%-60%" stays text
    expect(splitMarked(printfMarked('50%-60%% %d', [1])).text).toBe('50%-60% 1');
    expect(bottomUp('b\n a \n\n')).toBe('a\nb');
  });

  it('rounds to one decimal at most', () => {
    expect([oneDecimal(16 / 3), oneDecimal(14.5), oneDecimal(4), oneDecimal(68 / 3), oneDecimal(-0.01)]).toEqual([5.3, 14.5, 4, 22.7, 0]);
  });
});

describe('evaluateSkill', () => {
  it('formats the line functions at a level, in tooltip order (dsc2 and desc blocks bottom-up, dsc3 top-down)', () => {
    const lines = evaluateSkill(FIRE_BALL, index, defaultContext(FIRE_BALL, { level: 20, charLevel: 40 }));
    expect(lines.map((entry) => (entry.unavailable === true ? `${entry.key}: —` : `${entry.key}: ${entry.text}`))).toEqual([
      'dsc2-2: —',
      'dsc2-1: Cooldown: 1 second',
      'desc6: Attack Rating: 80',
      'desc5: first line 20\nsecond line',
      'desc4: Radius: 5.3 yards',
      'desc3: Enemy Fire Resist: -20%',
      'desc2: Fire Damage: 80-128',
      'desc1: Mana Cost: 14.5',
      'dsc3-1: Fire Ball Receives Bonuses From:',
      'dsc3-2: Fire Bolt: +6% Fire Damage per Level',
      // the game compiles lvl>1?7:7 as lvl > (1 ? 7 : 7)
      'dsc3-3: Attack Rating: 1 percent',
      // types 4 and 6 print "+%d" and no textb
      'dsc3-4: Attack Rating: +-3',
      'dsc3-5: +6 to Vitality',
    ]);
    const byKey = (key: string) => lines.find((entry) => entry.key === key);
    expect(byKey('desc1')).toMatchObject({ block: 'level', values: [14.5], before: 'Mana Cost: ', span: '14.5', after: '' });
    expect(byKey('desc4')).toMatchObject({ values: [5.3] });
    expect(byKey('desc5')).toMatchObject({ readsHardPoints: true, before: 'first line ', after: '\nsecond line' });
    expect(byKey('desc6')).toMatchObject({ readsCharLevel: true });
    expect(byKey('dsc2-1')).toMatchObject({ block: 'fixed' });
    expect(byKey('dsc3-1')).toMatchObject({ block: 'synergy', color: 2, values: [] });
    expect(byKey('dsc3-4')).toMatchObject({ values: [-3], before: 'Attack Rating: +', span: '-3' });
  });

  it('orders lines like the tooltip', () => {
    const keys = ['desc1', 'desc2', 'dsc2-1', 'dsc2-2', 'dsc3-1', 'dsc3-2', 'desc3'].map((key) => ({ key }));
    expect(tooltipOrder(keys).map(({ key }) => key)).toEqual(['dsc2-2', 'dsc2-1', 'desc3', 'desc2', 'desc1', 'dsc3-1', 'dsc3-2']);
  });

  it('applies synergy points and picks singular texts at exactly 1', () => {
    const at1 = evaluateSkill(FIRE_BALL, index, defaultContext(FIRE_BALL, { level: 1 }));
    expect(at1.find((entry) => entry.key === 'desc4')?.text).toBe('Radius: 4 yards');
    const withSynergy = evaluateSkill(FIRE_BALL, index, defaultContext(FIRE_BALL, { level: 1, synergyPoints: { 'Fire Bolt': 20 } }));
    // +120%
    expect(withSynergy.find((entry) => entry.key === 'desc2')?.text).toBe('Fire Damage: 22-44');
  });
});

describe('summon life (line function 13)', () => {
  const life = (level: number, difficulty?: 0 | 1 | 2) =>
    evaluateSkill(GOLEM, index, defaultContext(GOLEM, { level, difficulty })).find((entry) => entry.key === 'desc1');

  it('is the monstats life × (100 + calca) / 100 + calcb, in the context difficulty (Hell by default)', () => {
    expect(summonLife(20, 315, 0)).toBe(83);
    expect(summonLife(240, 0, 5)).toBe(245);
    expect(life(1)).toMatchObject({ text: 'Life: 647', values: [647], check: 'Summon life', difficulty: 2 });
    expect(life(1, 0)?.difficulty).toBe(0);
    // a life that is the same in every difficulty names none
    const same: SkillCalcSkill = { ...GOLEM, lines: [line('desc1', 13, { a: 16, ca: '0', summonLife: [5, 5, 5] })] };
    expect(evaluateSkill(same, index, defaultContext(same, { level: 1 }))[0]?.difficulty).toBeUndefined();
    expect([0, 1, 2].map((difficulty) => life(10, difficulty as 0 | 1 | 2)?.text)).toEqual(['Life: 83', 'Life: 684', 'Life: 2685']);
    expect(DEFAULT_DIFFICULTY).toBe(2);
  });

  it('is unavailable without the monstats life', () => {
    const bare: SkillCalcSkill = { ...GOLEM, lines: [line('desc1', 13, { a: 16, ca: '0' })] };
    expect(evaluateSkill(bare, index, defaultContext(bare, { level: 1 }))[0]).toMatchObject({ unavailable: true });
  });
});

describe('contexts and inputs', () => {
  it("gives the bare character the game's base 100 attack and movement speed", () => {
    // Maelstrom Cascade: 25 / max(2, 15 + (attackrate - 100) × lvl / 300) javelins per second stays 1 at level 40
    const at = (level: number) => evaluateSkill(GOLEM, index, defaultContext(GOLEM, { level })).find((entry) => entry.key === 'desc2');
    expect([1, 40, 110].map((level) => at(level)?.text)).toEqual([
      'Javelins per Second: 1',
      'Javelins per Second: 1',
      'Javelins per Second: 1',
    ]);
    expect(defaultContext(GOLEM, { level: 1 }).stats).toEqual(BARE_CHARACTER_STATS);
    expect(BARE_CHARACTER_STATS).toMatchObject({ attackrate: 100, velocitypercent: 100 });
  });

  it("adds +skills (skillBonus) to other skills' levels that have hard points, explicit skillLevels win", () => {
    const bolt = (options: Omit<SkillCalcOptions, 'level'>) =>
      evaluateSkill(GOLEM, index, defaultContext(GOLEM, { level: 5, ...options })).find((entry) => entry.key === 'desc3')?.text;
    expect(bolt({})).toBe('Bolt Level: 0');
    expect(bolt({ synergyPoints: { 'Fire Bolt': 10 } })).toBe('Bolt Level: 10');
    expect(bolt({ synergyPoints: { 'Fire Bolt': 10 }, skillBonus: 4 })).toBe('Bolt Level: 14');
    // no hard points: +skills do not give the skill (as in game)
    expect(bolt({ skillBonus: 4 })).toBe('Bolt Level: 0');
    expect(bolt({ synergyPoints: { 'Fire Bolt': 10 }, skillBonus: 4, skillLevels: { 'Fire Bolt': 23 } })).toBe('Bolt Level: 23');
    expect(defaultContext(GOLEM, { level: 5, synergyPoints: { 'Fire Bolt': 10, Attack: 0 }, skillBonus: 2 }).skillLevels).toEqual({
      'Fire Bolt': 12,
    });
  });

  it('derives hard points from the level for class skills and keeps item skills at 0', () => {
    expect(defaultContext(FIRE_BALL, { level: 30 })).toMatchObject({ level: 30, hardPoints: 20, charLevel: 110, stats: {} });
    expect(defaultContext(FIRE_BALL, { level: 5, hardPoints: 12 })).toMatchObject({ hardPoints: 5 });
    expect(defaultContext(FIRE_BALL, { level: 30, hardPoints: 1 })).toMatchObject({ hardPoints: 1 });
    const proc = index.record('Proc');
    expect(proc).toBeDefined();
    if (proc !== undefined) expect(defaultContext(proc, { level: 30 }).hardPoints).toBe(0);
  });

  it('lists the synergy inputs with their caps, the listed ones first', () => {
    expect(synergyInputs(FIRE_BALL, index)).toEqual([{ id: 'Fire Bolt', max: 20, listed: true }]);
    expect(maxSynergyPoints(FIRE_BALL, index)).toEqual({ 'Fire Bolt': 20 });
    const withUnlisted: SkillCalcSkill = { ...FIRE_BALL, unlistedSynergies: ['Attack', 'Nope'] };
    expect(synergyInputs(withUnlisted, index)).toEqual([
      { id: 'Fire Bolt', max: 20, listed: true },
      { id: 'Attack', max: 20, listed: false },
      { id: 'Nope', max: 20, listed: false },
    ]);
    expect(maxSynergyPoints(withUnlisted, index)).toEqual({ 'Fire Bolt': 20, Attack: 20, Nope: 20 });
    // one input per skill id: a repeated id (listed twice, or listed and unlisted) keeps its first place
    const repeated: SkillCalcSkill = {
      ...FIRE_BALL,
      synergies: ['Fire Bolt', 'Attack', 'Fire Bolt'],
      unlistedSynergies: ['Attack', 'Nope'],
    };
    expect(synergyInputs(repeated, index).map(({ id, listed }) => `${id}:${String(listed)}`)).toEqual([
      'Fire Bolt:true',
      'Attack:true',
      'Nope:false',
    ]);
  });

  it('tells whether item procs can cast the skill', () => {
    expect(itemTriggerInfo(FIRE_BALL).value).toBe('yes');
    expect(itemTriggerInfo({ id: 'x', maxHardPoints: 0, lines: [] }).value).toBe('unknown');
  });
});

describe('skillTable', () => {
  it('gives a cell per level, labels from the last column and drops rows unavailable everywhere', () => {
    const rows = skillTable(FIRE_BALL, index, [1, 20, 30, 50]);
    expect(rows.map((row) => row.key)).not.toContain('dsc2-2');
    expect(rows.slice(0, 3).map((row) => row.key)).toEqual(['dsc2-1', 'desc6', 'desc5']);
    const damage = rows.find((row) => row.key === 'desc2');
    expect(damage?.label).toBe('Fire Damage: …');
    expect(damage?.cells.map((cell) => cell.span)).toEqual(['10-20', '80-128', '160-228', '360-468']);
    expect(damage?.varies).toBe(true);
    expect(rows.find((row) => row.key === 'desc4')?.label).toBe('Radius: … yards');
    expect(rows.find((row) => row.key === 'dsc3-2')).toMatchObject({ varies: false, block: 'synergy' });
    expect(rows.find((row) => row.key === 'desc6')).toMatchObject({ readsCharLevel: true });
    expect(rows.find((row) => row.key === 'desc4')?.check).toBeUndefined();
    // the in-game check reason travels with the row
    expect(skillTable(GOLEM, index, [1, 10]).find((row) => row.key === 'desc1')).toMatchObject({ check: 'Summon life', varies: true });
  });
});
