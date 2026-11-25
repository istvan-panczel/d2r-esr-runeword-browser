import { describe, expect, it } from 'vitest';
import {
  bottomUp,
  buildSkillDetailsBundle,
  evalSimpleCalc,
  readComboFormula,
  readGrantSources,
  splitComboBonuses,
  splitSynergyList,
  type SkillDetailsInput,
} from './bundleSkillDetails.ts';
import { parseTsv } from './tsv.ts';

/** Rows as column → value records, so a test names only the cells it needs */
function table(columns: readonly string[], rows: readonly Record<string, string>[]) {
  return parseTsv([columns.join('\t'), ...rows.map((row) => columns.map((column) => row[column] ?? '').join('\t'))].join('\n'));
}

const SKILL_COLUMNS = [
  'skill',
  'charclass',
  'skilldesc',
  'reqlevel',
  'maxlvl',
  'reqskill1',
  'reqskill2',
  'reqskill3',
  'aura',
  'passive',
  'EType',
  'mana',
  'lvlmana',
  'manashift',
  'Param8',
];
const DESC_COLUMNS = [
  'skilldesc',
  'SkillPage',
  'SkillRow',
  'SkillColumn',
  'IconCel',
  'str name',
  'str long',
  ...[1, 2].flatMap((i) =>
    ['desc', 'dsc2'].flatMap((p) => [
      `${p}line${String(i)}`,
      `${p}texta${String(i)}`,
      `${p}textb${String(i)}`,
      `${p}calca${String(i)}`,
      `${p}calcb${String(i)}`,
    ])
  ),
  ...[1, 2, 3, 4, 5, 6, 7].flatMap((i) => [
    `dsc3line${String(i)}`,
    `dsc3texta${String(i)}`,
    `dsc3textb${String(i)}`,
    `dsc3calca${String(i)}`,
    `dsc3calcb${String(i)}`,
  ]),
];

function input(items: SkillDetailsInput['items'] = []): SkillDetailsInput {
  return {
    skills: table(SKILL_COLUMNS, [
      { skill: 'Attack', skilldesc: 'attack', reqlevel: '1', maxlvl: '1' },
      {
        skill: 'Fire Bolt',
        charclass: 'sor',
        skilldesc: 'fire bolt',
        reqlevel: '1',
        maxlvl: '20',
        EType: 'fire',
        mana: '8',
        lvlmana: '2',
        manashift: '6',
        Param8: '6',
      },
      { skill: 'Fire Ball', charclass: 'sor', skilldesc: 'fire ball', reqlevel: '12', maxlvl: '20', reqskill1: 'Fire Bolt' },
      { skill: 'Warmth', charclass: 'sor', skilldesc: 'warmth', reqlevel: '1', maxlvl: '20', passive: '1' },
      { skill: 'Fire Surge', skilldesc: 'fire surge', reqlevel: '1', maxlvl: '20' },
      { skill: 'Lonely Proc', skilldesc: 'lonely proc', reqlevel: '1', maxlvl: '20' },
      { skill: 'Hidden Proc', reqlevel: '1', maxlvl: '20' },
      { skill: 'Inferno', charclass: 'sor', skilldesc: 'inferno', reqlevel: '12', maxlvl: '20', Param8: '6' },
      { skill: 'Holy Fire', charclass: 'pal', skilldesc: 'holy fire', reqlevel: '6', maxlvl: '20', aura: '1', passive: '1' },
    ]),
    skilldesc: table(DESC_COLUMNS, [
      { skilldesc: 'attack', SkillPage: '0', IconCel: '2', 'str name': 'AttackName' },
      {
        skilldesc: 'fire bolt',
        SkillPage: '1',
        SkillRow: '1',
        SkillColumn: '3',
        IconCel: '0',
        'str name': 'FireBoltName',
        'str long': 'FireBoltLong',
        desctexta1: 'ManaCost',
        desccalca1: 'usmc',
        dsc2texta1: 'Stacks',
        dsc2calca1: '6',
        dsc2texta2: 'Cooldown1',
        dsc2textb2: 'Cooldowns',
        dsc2calca2: '2',
        dsc3line1: '40',
        dsc3texta1: 'Sksyn',
        dsc3textb1: 'FireBoltName',
        dsc3line2: '76',
        dsc3texta2: 'Firedplev',
        dsc3textb2: 'FireBallName',
        dsc3calca2: 'par8*2',
        dsc3line3: '76',
        dsc3texta3: 'Firedplev',
        dsc3textb3: 'WarmthName',
        dsc3calca3: 'clc1',
        dsc3line4: '18',
        dsc3texta4: 'BothNote',
      },
      {
        skilldesc: 'inferno',
        SkillPage: '1',
        SkillRow: '3',
        SkillColumn: '3',
        'str name': 'InfernoName',
        dsc3line1: '40',
        dsc3texta1: 'Sksyn',
        dsc3textb1: 'InfernoName',
        dsc3line2: '63',
        dsc3texta2: 'FireBallName',
        dsc3textb2: 'Alldplev',
        dsc3calca2: 'par8',
        dsc3line3: '67',
        dsc3texta3: 'WarmthName',
        dsc3textb3: 'Secplev',
        dsc3calca3: '1',
        dsc3line4: '25',
        dsc3texta4: 'FireBoltName',
        dsc3textb4: 'SecplevSuffix',
        dsc3line5: '18',
        dsc3texta5: 'WrittenSynergy',
        dsc3line6: '18',
        dsc3texta6: 'TwoCombos',
        dsc3texta7: 'OrphanName',
      },
      {
        skilldesc: 'fire ball',
        SkillPage: '1',
        SkillRow: '2',
        SkillColumn: '3',
        IconCel: '22',
        'str name': 'FireBallName',
        desctexta1: 'FbRadius',
        desccalca1: '4',
        desctexta2: 'FbSplit',
        desccalca2: '3',
        dsc2texta1: 'FbPinned1',
        dsc2texta2: 'FbPinned2',
      },
      {
        skilldesc: 'warmth',
        SkillPage: '1',
        SkillRow: '1',
        SkillColumn: '1',
        IconCel: '4',
        'str name': 'WarmthName',
        'str long': 'NoSuchKey',
        // Line function 6 prints "+" calca before the text: a constant reads "+5 to Strength", a formula is left out
        descline1: '6',
        desctexta1: 'ToStrength',
        desccalca1: '5',
        descline2: '6',
        desctexta2: 'ToStrength',
        desccalca2: 'pst1',
      },
      { skilldesc: 'fire surge', SkillPage: '0', IconCel: '70', 'str name': 'FireSurgeName', 'str long': 'FireSurgeName' },
      { skilldesc: 'lonely proc', SkillPage: '0', IconCel: '1', 'str name': 'LonelyName' },
      { skilldesc: 'holy fire', SkillPage: '2', SkillRow: '1', SkillColumn: '1', IconCel: '12', 'str name': 'HolyFireName' },
    ]),
    classes: [{ code: 'ama' }, { code: 'sor' }, { code: 'pal' }],
    strings: new Map([
      ['AttackName', 'Attack'],
      ['FireBoltName', 'Fire Bolt'],
      ['FireBoltLong', 'Create a flaming missile\nEvery cast grants a stack'],
      ['FireBallName', 'Fire Ball'],
      ['WarmthName', 'Warmth'],
      ['FireSurgeName', 'Fire Surge'],
      ['HolyFireName', 'Holy Fire'],
      ['LonelyName', 'Lonely Proc'],
      ['ManaCost', 'Mana Cost: %d'],
      ['FbRadius', 'Radius: %d yards'],
      ['FbSplit', 'Splits into %d'],
      ['FbPinned1', 'Pinned one'],
      ['ToStrength', ' to Strength'],
      ['FbPinned2', 'Pinned two'],
      ['Stacks', 'up to %d stacks\nFirestarter lasts'],
      ['Cooldown1', 'Cooldown: %d second'],
      ['Cooldowns', 'Cooldown: %d seconds'],
      ['Sksyn', '%s Receives Bonuses From:'],
      ['Firedplev', '%s: %+d%% Fire Damage per Level'],
      ['BothNote', 'Bolts split\nIf both Fire Bolt and Fire Ball have 20 levels:'],
      ['InfernoName', 'Inferno'],
      ['Alldplev', 'All Damage per Level'],
      ['Secplev', 'Second per Level'],
      ['SecplevSuffix', ': +0.20 Seconds per Level'],
      ['WrittenSynergy', 'Fire Ball: +0.5% Chance to Deal Double Damage'],
      ['TwoCombos', 'Life is tripled\nIf All Fire Skills have 20 levels:\nHits are doubled\nIf both Inferno and Fire Bolt have 20 levels:'],
    ]),
    items,
  };
}

describe('evalSimpleCalc', () => {
  const params = (n: number) => (n === 8 ? 6 : 0);
  it('evaluates integers, skill params and + - * / with parentheses', () => {
    expect(evalSimpleCalc('6', params)).toBe(6);
    expect(evalSimpleCalc('par8*2', params)).toBe(12);
    expect(evalSimpleCalc('(par8 + 4) / 3', params)).toBe(3);
    expect(evalSimpleCalc('-par8', params)).toBe(-6);
  });
  it('rejects formulas that need the skill level or other skills', () => {
    expect(evalSimpleCalc('clc6', params)).toBeNull();
    expect(evalSimpleCalc('usmc', params)).toBeNull();
    expect(evalSimpleCalc('ln12', params)).toBeNull();
    expect(evalSimpleCalc("skill('Fire Ball'.blvl)*par8", params)).toBeNull();
    expect(evalSimpleCalc('12/clc4', params)).toBeNull();
    expect(evalSimpleCalc('', params)).toBeNull();
  });
});

describe('splitComboBonuses', () => {
  it('reads each condition with the lines under it and keeps the lines before the first one', () => {
    expect(
      splitComboBonuses('Old rule\nIf both A and B C have 20 levels:\nFirst line\nsecond line\nIf Every Armor has 10 levels:\nTripled')
    ).toEqual({
      rest: ['Old rule'],
      combos: [
        { condition: 'If both A and B C have 20 levels', names: ['A', 'B C'], level: 20, text: ['First line', 'second line'] },
        { condition: 'If Every Armor has 10 levels', names: ['Every Armor'], level: 10, text: ['Tripled'] },
      ],
    });
  });
  it('leaves a text without a condition alone', () => {
    expect(splitComboBonuses('Magi, Skeleton King')).toEqual({ rest: ['Magi, Skeleton King'], combos: [] });
  });
});

describe('bottomUp', () => {
  it('reads a multi-line description string from the bottom', () => {
    expect(bottomUp('cast rate to a minimum\nTick rate goes down')).toBe('Tick rate goes down\ncast rate to a minimum');
  });
});

describe('buildSkillDetailsBundle', () => {
  const items: SkillDetailsInput['items'] = [
    {
      kind: 'unique',
      name: 'Hellmouth',
      mods: [
        { code: 'hit-skill', param: 'Fire Bolt', min: 5, max: 60 },
        { code: 'oskill', param: 'fire surge', min: 1, max: 3 },
        { code: 'oskill-hidden', param: 'Fire Ball', min: 1, max: 1 },
        { code: 'skill-rand', param: '3', min: 36, max: 64 },
      ],
    },
    { kind: 'unique', name: 'Hellmouth', mods: [{ code: 'hit-skill', param: 'Fire Bolt', min: 5, max: 60 }] },
    {
      kind: 'set',
      name: 'Arcanna Head',
      mods: [{ code: 'charged', param: 'Fire Ball', min: 7, max: 12 }],
      partialMods: [{ code: 'aura', param: 'Holy Fire', min: 3, max: 3 }],
    },
    {
      kind: 'runeword',
      name: 'Ember',
      mods: [
        { code: 'skill', param: 'Fire Bolt', min: 2, max: 2 },
        { code: 'oskill', param: 'Hidden Proc', min: 1, max: 1 },
      ],
    },
    { kind: 'gemword', name: 'Glow', mods: [{ code: 'oskill', param: 'No Such Skill', min: 1, max: 1 }] },
  ];
  const { bundle, counts, warnings } = buildSkillDetailsBundle(input(items));
  const byId = (id: string) => bundle.skills.find((skill) => skill.id === id);

  it('lists class skills in class / tab / row / column order, then granted class-less skills by name', () => {
    expect(bundle.skills.map((skill) => skill.id)).toEqual([
      'Warmth',
      'Fire Bolt',
      'Fire Ball',
      'Inferno',
      'Holy Fire',
      'Fire Surge',
      'Hidden Proc',
    ]);
    // Attack and Lonely Proc (no grant) are left out; Hidden Proc has no skilldesc row: named by its skills.txt id
    expect(byId('Hidden Proc')).toMatchObject({ name: 'Hidden Proc', internalName: true, cls: null, description: [] });
    expect(byId('Hidden Proc')?.icon).toBeUndefined();
    expect(byId('Fire Surge')?.internalName).toBeUndefined();
    expect(counts.skillDetailsInternalNames).toBe(1);
  });

  it('reads the scalar fields, the long description and the icon key', () => {
    expect(byId('Fire Bolt')).toMatchObject({
      name: 'Fire Bolt',
      cls: 'sor',
      page: 1,
      reqLevel: 1,
      maxLevel: 20,
      element: 'Fire',
      mana: [2, 0.5],
      description: ['Create a flaming missile', 'Every cast grants a stack'],
      icon: 'so-0',
    });
    expect(byId('Fire Ball')).toMatchObject({ reqSkills: ['Fire Bolt'], icon: 'so-22' });
    expect(byId('Fire Ball')?.mana).toBeUndefined();
    expect(byId('Warmth')?.type).toBe('passive');
    expect(byId('Holy Fire')).toMatchObject({ type: 'aura', icon: 'pa-12', page: 2 });
    expect(byId('Fire Surge')).toMatchObject({ cls: null, page: null, icon: 'gen-70', description: [] });
  });

  it('keeps constant description lines (bottom-up) and drops formula, plural-pair and mana lines', () => {
    expect(byId('Fire Bolt')?.lines).toEqual(['Firestarter lasts\nup to 6 stacks']);
  });

  it('prints the value of line functions 3-6 outside the string, as the calculator does (never the bare text)', () => {
    expect(byId('Warmth')?.lines).toEqual(['+5 to Strength']);
  });

  it('orders the lines as the tooltip (and the calculator) shows them: dsc2 bottom-up, then desc bottom-up', () => {
    expect(byId('Fire Ball')?.lines).toEqual(['Pinned two', 'Pinned one', 'Splits into 3', 'Radius: 4 yards']);
  });

  it('reads synergies with param values, "?" for formulas, and the "If both" rules as combo bonuses', () => {
    expect(byId('Fire Bolt')?.synergies).toEqual([
      { name: 'Fire Ball', text: '+12% Fire Damage per Level' },
      { name: 'Warmth', text: '+?% Fire Damage per Level' },
    ]);
    expect(byId('Fire Bolt')?.comboBonuses).toEqual([
      {
        condition: 'If both Fire Bolt and Fire Ball have 20 levels',
        skills: [
          { name: 'Fire Bolt', id: 'Fire Bolt' },
          { name: 'Fire Ball', id: 'Fire Ball' },
        ],
        level: 20,
        text: ['Bolts split'],
      },
    ]);
    expect(byId('Fire Bolt')?.notes).toBeUndefined();
  });

  it('reads the old synergy layouts (63 / 67 / 25) and a written-out "Skill: bonus" line as synergies', () => {
    expect(byId('Inferno')?.synergies).toEqual([
      { name: 'Fire Ball', text: '+6% All Damage per Level' },
      { name: 'Warmth', text: '+1 Second per Level' },
      { name: 'Fire Bolt', text: '+0.20 Seconds per Level' },
      { name: 'Fire Ball', text: '+0.5% Chance to Deal Double Damage' },
    ]);
  });

  it('splits a text with two conditions into two combo bonuses and keeps unresolved names without an id', () => {
    expect(byId('Inferno')?.comboBonuses).toEqual([
      {
        condition: 'If both Inferno and Fire Bolt have 20 levels',
        skills: [
          { name: 'Inferno', id: 'Inferno' },
          { name: 'Fire Bolt', id: 'Fire Bolt' },
        ],
        level: 20,
        text: ['Hits are doubled'],
      },
      { condition: 'If All Fire Skills have 20 levels', skills: [{ name: 'All Fire Skills' }], level: 20, text: ['Life is tripled'] },
    ]);
    expect(byId('Inferno')?.notes).toBeUndefined();
  });

  it('skips dsc3 lines without a line function (the game shows nothing)', () => {
    expect(warnings.some((warning) => warning.includes('OrphanName'))).toBe(false);
  });

  it('collects visible grants per skill, deduplicated, with chance / charges / partial', () => {
    const name = (i: number) => bundle.items[i]?.name;
    expect(bundle.items).toEqual([
      { kind: 'unique', name: 'Hellmouth' },
      { kind: 'set', name: 'Arcanna Head' },
      { kind: 'runeword', name: 'Ember' },
    ]);
    expect(byId('Fire Bolt')?.grantedBy?.map((grant) => ({ ...grant, item: name(grant.item) }))).toEqual([
      { item: 'Hellmouth', how: 'hit-skill', level: 60, chance: 5 },
      { item: 'Ember', how: 'skill', level: 2 },
    ]);
    expect(byId('Fire Surge')?.grantedBy).toEqual([{ item: 0, how: 'oskill', level: [1, 3] }]);
    // The hidden grant is listed with `hidden`, the random skill range is not a grant (randomGrants)
    expect(byId('Fire Ball')?.grantedBy).toEqual([
      { item: 0, how: 'oskill', level: 1, hidden: true },
      { item: 1, how: 'charged', level: 12, charges: 7 },
    ]);
    expect(counts.skillGrantsHidden).toBe(1);
    expect(byId('Holy Fire')?.grantedBy).toEqual([{ item: 1, how: 'aura', level: 3, partial: true }]);
  });

  it('warns about unknown skills and missing strings', () => {
    expect(warnings).toContain('skilldetails: unknown skill in oskill "No Such Skill" (gemword Glow)');
    expect(warnings).toContain('skilldetails: skill "Warmth" description string "NoSuchKey" not in the strings');
  });
});

/** `<code>1 <param>1 <min>1 <max>1 … <code>n …` */
const propColumns = (n: number, ...parts: string[]) =>
  Array.from({ length: n }, (_, i) => parts.map((part) => `${part}${String(i + 1)}`)).flat();

describe('readGrantSources', () => {
  it('reads uniques (not disabled), set items with partial props and runes.txt recipes as runewords or gemwords', () => {
    const strings = new Map([
      ['Hellmouth', 'Hellmouth'],
      ['Arcanna Head', "Arcanna's Head"],
      ['Runeword1', 'Ember'],
      ['Gem1', 'Glow'],
    ]);
    const sources = readGrantSources({
      uniqueitems: table(
        ['index', 'disabled', ...propColumns(12, 'prop', 'par', 'min', 'max')],
        [
          { index: 'Hellmouth', prop1: 'hit-skill', par1: 'Fire Bolt', min1: '5', max1: '60' },
          { index: 'Old', disabled: '1', prop1: 'oskill', par1: 'Teleport', min1: '1', max1: '1' },
        ]
      ),
      setitems: table(
        [
          'index',
          ...propColumns(9, 'prop', 'par', 'min', 'max'),
          ...['a', 'b'].flatMap((side) => propColumns(5, 'aprop', 'apar', 'amin', 'amax').map((column) => `${column}${side}`)),
        ],
        [
          {
            index: 'Arcanna Head',
            prop1: 'charged',
            par1: 'Fire Ball',
            min1: '7',
            max1: '12',
            aprop1a: 'aura',
            apar1a: 'Holy Fire',
            amin1a: '3',
            amax1a: '3',
          },
        ]
      ),
      runes: [
        {
          key: 'Runeword1',
          itypes: [],
          etypes: [],
          codes: ['r01', 'jew'],
          mods: [{ code: 'oskill', param: 'Fire Surge', min: 1, max: 1 }],
        },
        { key: 'Gem1', itypes: [], etypes: [], codes: ['gsr'], mods: [{ code: 'aura', param: 'Holy Fire', min: 2, max: 2 }] },
        { key: 'NoName', itypes: [], etypes: [], codes: ['r01'], mods: [] },
      ],
      strings,
      isRune: (code) => code === 'r01',
    });
    expect(sources).toEqual([
      { kind: 'unique', name: 'Hellmouth', mods: [{ code: 'hit-skill', param: 'Fire Bolt', min: 5, max: 60 }] },
      {
        kind: 'set',
        name: "Arcanna's Head",
        mods: [{ code: 'charged', param: 'Fire Ball', min: 7, max: 12 }],
        partialMods: [{ code: 'aura', param: 'Holy Fire', min: 3, max: 3 }],
      },
      { kind: 'runeword', name: 'Ember', mods: [{ code: 'oskill', param: 'Fire Surge', min: 1, max: 1 }] },
      { kind: 'gemword', name: 'Glow', mods: [{ code: 'aura', param: 'Holy Fire', min: 2, max: 2 }] },
    ]);
  });
});

describe('buildSkillDetailsBundle: every source kind', () => {
  const SKILLS = [...SKILL_COLUMNS, 'calc4', 'passivestat1', 'aurastat1', 'srvmissile'];
  const skills = table(SKILLS, [
    { skill: 'Attack', skilldesc: 'attack', reqlevel: '1', maxlvl: '1' },
    { skill: 'Kick', skilldesc: 'kick', reqlevel: '1', maxlvl: '1' },
    { skill: 'Holy Bolt', charclass: 'pal', skilldesc: 'holy bolt', reqlevel: '1', maxlvl: '20' },
    { skill: 'Zeal', charclass: 'pal', skilldesc: 'zeal', reqlevel: '1', maxlvl: '20', Param8: '15' },
    { skill: 'Bone Spear', charclass: 'nec', skilldesc: 'bone spear', reqlevel: '1', maxlvl: '20' },
    { skill: 'Bone Wave', charclass: 'nec', skilldesc: 'bone wave', reqlevel: '1', maxlvl: '20' },
    {
      skill: 'Combat Mastery',
      charclass: 'bar',
      skilldesc: 'combat mastery',
      reqlevel: '1',
      maxlvl: '20',
      aura: '1',
      passive: '1',
      passivestat1: 'damagepercent',
    },
    {
      skill: 'Blade Nova',
      charclass: 'ass',
      skilldesc: 'blade nova',
      reqlevel: '1',
      maxlvl: '20',
      calc4: "((skill('Dragon Tail'.blvl)==20)+(skill('Blade Nova'.blvl)==20)*(skill('Holy Bolt'.blvl)==20))>0",
    },
    { skill: 'Dragon Tail', charclass: 'ass', skilldesc: 'dragon tail', reqlevel: '1', maxlvl: '20' },
    // An item copy of the class skill (same skilldesc row), a mercenary copy, a hidden power read by Holy Bolt
    { skill: 'Holy Bolt Weapon Damage', skilldesc: 'holy bolt', reqlevel: '1', maxlvl: '20' },
    { skill: 'Holy Bolt Hireling', skilldesc: 'holy bolt', reqlevel: '1', maxlvl: '20' },
    { skill: 'Holy Bolt Enhancement', reqlevel: '1', maxlvl: '1' },
    { skill: 'Holy Bolt Counter', reqlevel: '1', maxlvl: '1' },
    { skill: 'Shrine A', skilldesc: 'shrine a', reqlevel: '1', maxlvl: '1' },
    { skill: 'Shrine B', skilldesc: 'shrine b', reqlevel: '1', maxlvl: '1' },
    { skill: 'Old Proc Defunct', skilldesc: 'kick', reqlevel: '1', maxlvl: '1' },
    { skill: 'Paladin Ascendancy Tier 4', reqlevel: '1', maxlvl: '1' },
    { skill: 'Redemption Buff', reqlevel: '1', maxlvl: '1' },
    { skill: 'Artefact Skill', reqlevel: '1', maxlvl: '1' },
    { skill: 'Zeal Comment Power', reqlevel: '1', maxlvl: '1' },
  ]);
  // Holy Bolt's own formula reads the hidden power
  // A `*` comment column naming a power is no formula read
  const skillsWithReader = table(
    [...SKILLS, 'calc1', '*Notes'],
    skills.rows.map((row) => ({
      ...Object.fromEntries(SKILLS.map((column) => [column, row.str(column)])),
      calc1: row.str('skill') === 'Holy Bolt' ? "skill('Holy Bolt Enhancement'.lvl)*5" : '',
      '*Notes': row.str('skill') === 'Zeal' ? "reads skill('Zeal Comment Power'.lvl) in game" : '',
    }))
  );
  const desc = (skilldesc: string, extra: Record<string, string> = {}) => ({ skilldesc, IconCel: '1', ...extra });
  const skilldesc = table(DESC_COLUMNS, [
    desc('attack', { SkillPage: '0', 'str name': 'AttackName' }),
    desc('kick', { SkillPage: '0', 'str name': 'KickName', 'str long': 'KickLong' }),
    desc('holy bolt', { SkillPage: '1', SkillRow: '1', SkillColumn: '1', 'str name': 'HolyBoltName' }),
    desc('zeal', {
      SkillPage: '1',
      SkillRow: '1',
      SkillColumn: '2',
      'str name': 'ZealName',
      dsc3line1: '40',
      dsc3texta1: 'Sksyn',
      dsc3textb1: 'ZealName',
      dsc3line2: '74',
      dsc3texta2: 'ZealList',
      dsc3calca2: 'par8',
    }),
    desc('bone spear', {
      SkillPage: '1',
      SkillRow: '1',
      SkillColumn: '1',
      'str name': 'BoneSpearName',
      dsc3line1: '74',
      dsc3texta1: 'BoneList',
      dsc3calca1: '2',
      dsc3line2: '79',
      dsc3texta2: 'HexDuration',
      dsc3textb2: 'BoneWaveName',
      dsc3calca2: '10',
      dsc3calcb2: '25',
    }),
    desc('bone wave', { SkillPage: '1', SkillRow: '2', SkillColumn: '1', 'str name': 'BoneWaveName' }),
    desc('combat mastery', { SkillPage: '1', SkillRow: '1', SkillColumn: '1', 'str name': 'CombatMasteryName' }),
    desc('blade nova', {
      SkillPage: '1',
      SkillRow: '1',
      SkillColumn: '1',
      'str name': 'BladeNovaName',
      dsc3line1: '18',
      dsc3texta1: 'BladeNovaCombo',
    }),
    desc('dragon tail', { SkillPage: '1', SkillRow: '2', SkillColumn: '1', 'str name': 'DragonTailName' }),
    desc('shrine a', { SkillPage: '0', 'str name': 'ShrineAName' }),
    desc('shrine b', { SkillPage: '0', 'str name': 'ShrineBName' }),
  ]);
  const strings = new Map([
    ['AttackName', 'Attack'],
    ['KickName', 'Kick'],
    ['KickLong', 'kick target'],
    ['HolyBoltName', 'Holy Bolt'],
    ['ZealName', 'Zeal'],
    ['BoneSpearName', 'Bone Spear'],
    ['BoneWaveName', 'Bone Wave'],
    ['CombatMasteryName', 'Combat Mastery'],
    ['BladeNovaName', 'Blade Nova'],
    ['DragonTailName', 'Dragon Tail'],
    ['ShrineAName', 'Shrine A'],
    ['ShrineBName', 'Shrine B'],
    ['Sksyn', '%s Receives Bonuses From:'],
    ['ZealList', 'Holy Bolt: %+d%% Attack Rating per Level'],
    ['BoneList', 'Bone Spear, Wave: %+d%% Maximum Damage per Level'],
    ['HexDuration', '%s: Hex Duration +%d seconds per level'],
    ['BladeNovaCombo', 'Bonuses are doubled\nIf both Blade Nova and Any Finishing Move have 20 levels:'],
    ['boltpowerdesc', 'more damage\nHoly Bolt deals'],
    ['redemptiondesc', 'You gain 10% magic damage on casting a skill'],
    ['artefactdesc', 'Usage cooldown: 300 seconds\nFreezes all nearby enemies'],
  ]);
  const items: SkillDetailsInput['items'] = [
    {
      kind: 'unique',
      name: 'Bolter',
      mods: [
        { code: 'oskill-hidden', param: 'Holy Bolt Enhancement', min: 1, max: 1 },
        { code: 'oskill-hidden', param: 'Holy Bolt Counter', min: 1, max: 1 },
        { code: 'oskill-hidden', param: 'Zeal Comment Power', min: 1, max: 1 },
        { code: 'mythicaldesc', param: '7', min: 1, max: 1 },
        { code: 'oskill', param: 'Old Proc Defunct', min: 1, max: 1 },
        { code: 'skill-rand', param: '5', min: 2, max: 3 },
        { code: 'skill-rand', param: '9', min: 2, max: 8 },
      ],
    },
    {
      kind: 'setBonus',
      name: 'Holy Set',
      mods: [{ code: 'oskill', param: 'Holy Bolt Weapon Damage', min: 3, max: 3 }],
      extra: { pieces: 2 },
    },
    { kind: 'setBonus', name: 'Holy Set', mods: [{ code: 'hit-skill', param: 'Zeal', min: 5, max: 10 }], extra: { full: true } },
    { kind: 'affix', name: 'of Bolts', mods: [{ code: 'oskill', param: 'Holy Bolt', min: 1, max: 2 }], merge: true },
    { kind: 'affix', name: 'of Bolts', mods: [{ code: 'oskill', param: 'Holy Bolt', min: 5, max: 8 }], merge: true },
    {
      kind: 'cube',
      name: 'Aura Forging',
      href: '/cube-recipes?family=aura-forging',
      mods: [
        { code: 'aura', param: 'Zeal', min: 10, max: 10 },
        { code: 'aura', param: 'Holy Bolt', min: -10, max: -10 },
      ],
      merge: true,
    },
    { kind: 'unique', name: 'Guardian', mods: [{ code: 'shrine-pool', param: null, min: 1, max: 1 }] },
    {
      kind: 'ascendancy',
      name: 'Templar',
      mods: [{ code: 'gethit-skill', param: 'Zeal', min: 10, max: 60 }],
      extra: { tier: 5 },
      text: [['Templar text']],
    },
    {
      kind: 'mercenary',
      name: 'Desert Mercenary',
      mods: [{ code: 'mercenary', param: 'Holy Bolt Hireling', min: 3, max: 3 }],
      extra: { merc: { type: 'Combat', difficulty: 'normal' } },
      merge: true,
    },
    {
      kind: 'mercenary',
      name: 'Desert Mercenary',
      mods: [{ code: 'mercenary', param: 'Holy Bolt Hireling', min: 9, max: 9 }],
      extra: { merc: { type: 'Combat', difficulty: 'normal' } },
      merge: true,
    },
    { kind: 'basic', name: 'Every character', mods: [{ code: 'basic', param: 'Kick', min: 1, max: 1 }] },
    {
      kind: 'unique',
      name: 'Redemption',
      mods: [
        { code: 'cast-skill', param: 'Redemption Buff', min: 100, max: 1 },
        { code: 'mythicaldesc', param: '8', min: 1, max: 1 },
      ],
    },
    {
      kind: 'scroll',
      name: 'Alien Artefact',
      detail: 'Alien Artefact 1',
      descKey: 'artefactdesc',
      mods: [{ code: 'scroll', param: 'Artefact Skill', min: 1, max: 1 }],
    },
  ];
  const groups = new Map([
    [
      'shrine-pool',
      { code: 'shrine-pool', pickMode: 0, entries: [{ prop: 'aura', parMin: '13', parMax: '14', modMin: 1, modMax: 1, chance: 1 }] },
    ],
  ]);
  const { bundle, counts, warnings } = buildSkillDetailsBundle({
    skills: skillsWithReader,
    skilldesc,
    classes: [{ code: 'ama' }, { code: 'sor' }, { code: 'nec' }, { code: 'pal' }, { code: 'bar' }, { code: 'dru' }, { code: 'ass' }],
    strings,
    items,
    groups,
    mythicalKey: (param) => ({ '7': 'boltpowerdesc', '8': 'redemptiondesc' })[param] ?? null,
  });
  const byId = (id: string) => bundle.skills.find((skill) => skill.id === id);
  const grantsOf = (id: string) =>
    byId(id)?.grantedBy?.map(({ item, ...grant }) => ({
      ...grant,
      item: `${bundle.items[item]?.kind ?? ''} ${bundle.items[item]?.name ?? ''}`,
    }));

  it('lists the mercenary copy, the basic skill and the pool skills; not the hidden power or the DEFUNCT row', () => {
    const classLess = bundle.skills.filter((skill) => skill.cls === null).map((skill) => skill.id);
    expect(classLess).toEqual([
      'Artefact Skill',
      'Holy Bolt Hireling',
      'Holy Bolt Weapon Damage',
      'Kick',
      'Redemption Buff',
      'Shrine A',
      'Shrine B',
    ]);
    expect(byId('Holy Bolt Hireling')).toMatchObject({ name: 'Holy Bolt', origin: 'mercenary', variantOf: 'Holy Bolt' });
    expect(byId('Holy Bolt Weapon Damage')).toMatchObject({ variantOf: 'Holy Bolt' });
    expect(byId('Holy Bolt Weapon Damage')?.origin).toBeUndefined();
    expect(byId('Kick')).toMatchObject({ origin: 'basic', description: ['kick target'] });
    expect(warnings).toContain('skilldetails: grant of a DEFUNCT skills.txt row: Old Proc Defunct (unique Bolter)');
  });

  it('reads set bonuses, merged affix tiers, cube families (no removals), ascendancy tiers, mercenaries and pools', () => {
    expect(grantsOf('Holy Bolt Weapon Damage')).toEqual([{ item: 'setBonus Holy Set', how: 'oskill', level: 3, pieces: 2 }]);
    expect(grantsOf('Zeal')).toEqual([
      { item: 'setBonus Holy Set', how: 'hit-skill', chance: 5, level: 10, full: true },
      { item: 'cube Aura Forging', how: 'aura', level: 10 },
      { item: 'ascendancy Templar', how: 'gethit-skill', chance: 10, level: 60, tier: 5 },
    ]);
    expect(grantsOf('Holy Bolt')).toEqual([{ item: 'affix of Bolts', how: 'oskill', level: [1, 8] }]);
    expect(grantsOf('Holy Bolt Hireling')).toEqual([
      { item: 'mercenary Desert Mercenary', how: 'mercenary', level: [3, 9], merc: { type: 'Combat', difficulty: 'normal' } },
    ]);
    expect(grantsOf('Shrine A')).toEqual([{ item: 'unique Guardian', how: 'aura', level: 1, pool: 50 }]);
    expect(grantsOf('Shrine B')).toEqual([{ item: 'unique Guardian', how: 'aura', level: 1, pool: 50 }]);
    expect(bundle.items.find((item) => item.kind === 'cube')).toEqual({
      kind: 'cube',
      name: 'Aura Forging',
      href: '/cube-recipes?family=aura-forging',
    });
  });

  it('lists random skill ranges once, by class tree', () => {
    // Rows 2-3 are the Paladin tree (Holy Bolt, Zeal); rows 2-8 are no single tree
    expect(bundle.randomGrants).toEqual([
      { item: bundle.items.findIndex((item) => item.name === 'Bolter'), how: 'skill', level: 5, cls: 'pal' },
    ]);
    expect(
      warnings.some((warning) => warning.startsWith('skilldetails: random skill range 2-8 (unique Bolter) is not whole class trees'))
    ).toBe(true);
  });

  it('lists a hidden power read by a skill formula under modifiedBy, with the item text; plumbing left out', () => {
    expect(byId('Holy Bolt')?.modifiedBy).toEqual(['Holy Bolt Enhancement']);
    expect(bundle.powers).toEqual([
      {
        id: 'Holy Bolt Enhancement',
        sources: [{ item: bundle.items.findIndex((item) => item.name === 'Bolter'), text: [['Holy Bolt deals', 'more damage']] }],
      },
    ]);
    // Zeal Comment Power is a power too, but no formula reads it (only a comment column names it)
    expect(counts).toMatchObject({ skillItemPowers: 2, skillItemPowersUnexplained: 0 });
  });

  it('reads "A, B: bonus" synergy lists (with the shared prefix), type 79 values and class skills first', () => {
    expect(byId('Zeal')?.synergies).toEqual([{ name: 'Holy Bolt', text: '+15% Attack Rating per Level' }]);
    expect(byId('Bone Spear')?.synergies).toEqual([
      { name: 'Bone Spear', text: '+2% Maximum Damage per Level' },
      { name: 'Bone Wave', text: '+2% Maximum Damage per Level' },
      { name: 'Bone Wave', text: 'Hex Duration +0.4 seconds per level' },
    ]);
  });

  it('reads a combo formula when the text names no skill, and a passive with both flags', () => {
    expect(byId('Blade Nova')?.comboBonuses?.[0]?.formula).toEqual({
      calc: "calc4: ((skill('Dragon Tail'.blvl)==20)+(skill('Blade Nova'.blvl)==20)*(skill('Holy Bolt'.blvl)==20))>0",
      anyOf: [
        [{ name: 'Dragon Tail', id: 'Dragon Tail' }],
        [
          { name: 'Blade Nova', id: 'Blade Nova' },
          { name: 'Holy Bolt', id: 'Holy Bolt' },
        ],
      ],
    });
    expect(byId('Combat Mastery')?.type).toBe('passive');
  });

  it("shows a skill scroll's own description and a reviewed mythicaldesc as the item text", () => {
    const itemIndex = (name: string) => bundle.items.findIndex((item) => item.name === name);
    expect(byId('Artefact Skill')?.itemText).toEqual([
      {
        name: 'Alien Artefact',
        item: itemIndex('Alien Artefact'),
        source: 'string',
        text: ['Freezes all nearby enemies', 'Usage cooldown: 300 seconds'],
      },
    ]);
    expect(bundle.items[itemIndex('Alien Artefact')]).toEqual({ kind: 'scroll', name: 'Alien Artefact', detail: 'Alien Artefact 1' });
    // ITEM_TEXT_STRINGS: Redemption Buff ← redemptiondesc, found on the granting unique's mythicaldesc
    expect(byId('Redemption Buff')?.itemText).toEqual([
      { name: 'Redemption', item: itemIndex('Redemption'), source: 'string', text: ['You gain 10% magic damage on casting a skill'] },
    ]);
  });

  it('reads no formula in a comment column', () => {
    expect(byId('Zeal')?.modifiedBy).toBeUndefined();
    expect(bundle.powers?.map((power) => power.id)).toEqual(['Holy Bolt Enhancement']);
  });

  it('warns about an ascendancy tier row no tier grants', () => {
    expect(warnings).toContain('skilldetails: ascendancy tier row "Paladin Ascendancy Tier 4" is not granted by any ascendancy tier');
  });
});

describe('readComboFormula / splitSynergyList', () => {
  it('reads an or-of-ands of exact hard point tests, else null', () => {
    expect(readComboFormula("((skill('A B'.blvl)==20)+(skill('C'.blvl)==20)*(skill('D'.blvl)==20))>0")).toEqual([
      [{ name: 'A B', level: 20 }],
      [
        { name: 'C', level: 20 },
        { name: 'D', level: 20 },
      ],
    ]);
    expect(readComboFormula("(skill('A'.blvl)+skill('B'.blvl))>39")).toBeNull();
  });
  it('splits a two-line list and expands the first name prefix', () => {
    const known = new Set(['Zeal', 'Holy Rain', 'Bone Spear', 'Bone Spirit']);
    expect(splitSynergyList('Zeal,\nHoly Rain: +6% Magic Damage', (name) => known.has(name))).toEqual({
      names: ['Zeal', 'Holy Rain'],
      text: '+6% Magic Damage',
    });
    expect(splitSynergyList('Bone Spear, Spirit: x', (name) => known.has(name))?.names).toEqual(['Bone Spear', 'Bone Spirit']);
    expect(splitSynergyList('Zeal has a 10% chance: x', (name) => known.has(name))).toBeNull();
  });
});

describe('buildSkillDetailsBundle: anointment item types', () => {
  const anointment = (slot: string | null, min: number, max: number): SkillDetailsInput['items'][number] => ({
    kind: 'cube',
    name: 'Anointment',
    detail: 'of Fire Ball',
    href: '/enhance?tab=anointment',
    mods: [{ code: 'hit-skill', param: 'Fire Ball', min, max }],
    merge: true,
    ...(slot === null ? {} : { extra: { slots: [slot] } }),
  });
  const { bundle } = buildSkillDetailsBundle(
    input([
      anointment('Bow', 5, 20),
      anointment('Axe', 5, 20),
      anointment('Bow', 5, 20),
      anointment('Ring', 5, 30),
      anointment(null, 5, 10),
    ])
  );
  const grants = bundle.skills.find((skill) => skill.id === 'Fire Ball')?.grantedBy ?? [];

  it('joins the item types of one grant and keeps other levels and rows without a type apart', () => {
    expect(grants.map((grant) => [grant.level, grant.slots])).toEqual([
      [10, undefined],
      [20, ['Bow', 'Axe']],
      [30, ['Ring']],
    ]);
    expect(bundle.items.filter((item) => item.name === 'Anointment')).toEqual([
      { kind: 'cube', name: 'Anointment', detail: 'of Fire Ball', href: '/enhance?tab=anointment' },
    ]);
  });
});
