import { describe, expect, it } from 'vitest';
import type { Affix } from '../engine/schema.ts';
import {
  compactSlots,
  cubeFamilyOf,
  readAffixSources,
  readArchaeologySources,
  readAscendancySources,
  readBasicSources,
  readCubeSources,
  readMercenarySources,
  readSetBonusSources,
} from './skillGrantSources.ts';
import { notesAbout, readItemNotes } from './skillItemTexts.ts';
import { parseTsv } from './tsv.ts';

function table(columns: readonly string[], rows: readonly Record<string, string>[]) {
  return parseTsv([columns.join('\t'), ...rows.map((row) => columns.map((column) => row[column] ?? '').join('\t'))].join('\n'));
}

const affix = (overrides: Partial<Affix>): Affix => ({
  id: 1,
  kind: 's',
  name: 'of Skill Master',
  lvl: 1,
  maxLvl: 0,
  reqLvl: 1,
  cls: null,
  reqCls: null,
  clsReqLvl: 0,
  freq: 1,
  group: 1,
  rare: true,
  itypes: ['amul'],
  etypes: [],
  mods: [{ prop: 'oskill', param: 'Venom Veil', min: 10, max: 20 }],
  stats: [],
  text: [],
  ...overrides,
});

describe('skill grant sources', () => {
  it('reads sets.txt partial bonuses by piece count and the full set, skipping the old sets', () => {
    const sets = table(
      ['index', 'name', 'PCode2a', 'PParam2a', 'PMin2a', 'PMax2a', 'FCode1', 'FParam1', 'FMin1', 'FMax1'],
      [
        {
          index: 'Cow',
          name: 'CowName',
          PCode2a: 'oskill',
          PParam2a: 'Teleport',
          PMin2a: '1',
          PMax2a: '1',
          FCode1: 'hit-skill',
          FParam1: 'Judgement Proc',
          FMin1: '25',
          FMax1: '40',
        },
        { index: 'Cow_old', name: 'CowName', FCode1: 'oskill', FParam1: 'Teleport', FMin1: '1', FMax1: '1' },
        { index: 'Wolves-NM', name: 'Wolves-NM', FCode1: 'skill', FParam1: 'Fire Mastery', FMin1: '2', FMax1: '2' },
      ]
    );
    expect(
      readSetBonusSources(
        sets,
        new Map([
          ['CowName', "Cow King's Steels"],
          ['Wolves-NM', 'Wolves'],
        ])
      )
    ).toEqual([
      { kind: 'setBonus', name: "Cow King's Steels", mods: [{ code: 'oskill', param: 'Teleport', min: 1, max: 1 }], extra: { pieces: 2 } },
      {
        kind: 'setBonus',
        name: "Cow King's Steels",
        mods: [{ code: 'hit-skill', param: 'Judgement Proc', min: 25, max: 40 }],
        extra: { full: true },
      },
      // The hireling sets' difficulty rows share the display name: the difficulty is the detail
      {
        kind: 'setBonus',
        name: 'Wolves',
        detail: 'Nightmare',
        mods: [{ code: 'skill', param: 'Fire Mastery', min: 2, max: 2 }],
        extra: { full: true },
      },
    ]);
  });

  it('keeps affixes on item types a base has, each row with its own types as detail', () => {
    const sources = readAffixSources(
      [affix({}), affix({ id: 2, itypes: ['amul', 'rin'] }), affix({ id: 3, name: 'of Summon Aura', itypes: ['mrn0'], rare: false })],
      (code) => ({ amul: 'Amulet', rin: 'Ring' })[code] ?? code,
      new Set(['amul', 'rin']),
      new Map()
    );
    expect(sources.map((source) => [source.name, source.detail, source.merge])).toEqual([
      ['of Skill Master', 'Magic / rare suffix · Amulet', true],
      ['of Skill Master', 'Magic / rare suffix · Amulet, Ring', true],
    ]);
  });

  it('keeps an automagic row only through the auto prefix of an obtainable base, named after the bases when nameless', () => {
    const automagic = (id: number, name: string, group: number) =>
      affix({ id, kind: 'a', name, group, itypes: ['amul'], mods: [{ prop: 'hit-skill', param: 'Ice Fangs', min: 5, max: 8 }] });
    const sources = readAffixSources(
      [automagic(1, '', 322), automagic(2, '', 40), automagic(3, 'Sharp', 40)],
      (code) => code,
      new Set(['amul']),
      new Map([[40, ['Sorceress Orb', 'Eagle Orb']]])
    );
    expect(sources.map((source) => [source.name, source.detail])).toEqual([
      ['Eagle Orb / Sorceress Orb', 'Automagic · Eagle Orb, Sorceress Orb'],
      ['Sharp', 'Automagic · Eagle Orb, Sorceress Orb'],
    ]);
  });

  it('names a cube row by its enhance tab or cube family', () => {
    expect(cubeFamilyOf('Anointment - Ring 87 (of Skill Master - Venom Veil)', undefined)).toEqual({
      name: 'Anointment',
      href: '/enhance?tab=anointment',
    });
    expect(cubeFamilyOf('Vessel of Souls Tier 1 - hit-skill 1', undefined)?.href).toBe('/enhance?tab=vessel');
    expect(cubeFamilyOf('Aura Forging', { id: 'aura-forging', label: 'Aura forging (amulets)' })).toEqual({
      name: 'Aura forging (amulets)',
      href: '/cube-recipes?family=aura-forging',
    });
    expect(cubeFamilyOf('Kill Ledger Trap', undefined)).toBeNull();
  });

  it('makes each anointment row its own item with the item type of its pool', () => {
    const output = (mod: string, param: string) => [{ mods: [{ mod, param, min: 25, max: 60 }] }];
    const rows = [
      { description: 'Anointment - Bow 3 (of Berserk)', inputs: ['bow,nru'], outputs: output('att-skill', 'Berserk') },
      { description: 'Anointment - Odd 1 (of Berserk)', inputs: ['odd,nru'], outputs: output('att-skill', 'Berserk') },
      { description: 'Aura Forging 1', inputs: ['amul'], outputs: output('aura', 'Might') },
    ];
    const families = [
      { name: 'Anointment', href: '/enhance?tab=anointment' },
      { name: 'Anointment', href: '/enhance?tab=anointment' },
      { name: 'Aura forging', href: '/cube-recipes?family=aura-forging' },
    ];
    const sources = readCubeSources(
      rows,
      (i) => families[i] ?? null,
      (cell) => (cell === 'bow,nru' ? 'Bow' : undefined)
    );
    expect(sources.map((source) => [source.name, source.detail, source.extra])).toEqual([
      ['Anointment', 'of Berserk', { slots: ['Bow'] }],
      // an input cell that is no anointment pool's: no item type, not a guess
      ['Anointment', 'of Berserk', undefined],
      ['Aura forging', undefined, undefined],
    ]);
  });

  it('writes a whole slot group (or most of one) by its name', () => {
    const groups = [
      { name: 'all 4 weapon item types', slots: ['Axe', 'Bow', 'Club', 'Sword'] },
      { name: 'all 1 gloves item types', slots: ['Gloves'] },
      { name: 'all 3 ring item types', slots: ['Ring', 'Loop', 'Band'] },
    ];
    expect(compactSlots(['Gloves', 'Ring', 'Loop', 'Band', 'Axe', 'Bow', 'Club'], groups)).toEqual([
      'all 4 weapon item types (except Sword)',
      'Gloves',
      'all 3 ring item types',
    ]);
    // half of a group or less: the types; unknown types last
    expect(compactSlots(['Bow', 'Club', 'Loop', 'Quiver'], groups)).toEqual(['Bow', 'Club', 'Loop', 'Quiver']);
  });

  it('reads the ascendancy tiers (without class-skills), their panel text and the Lich King bonus', () => {
    const toml = [
      '[ascendancies]',
      'lich_king = ["lich-king-bonus=1"]',
      'lich_king_tip = "@d2r:LichTip"',
      '[[ascendancy]]',
      'name = "Awakened"',
      'title = "@d2r:AwakenedName"',
      'tier4 = ["class-skills=1", "aura-hidden[787]=1"]',
      'tier5 = ["class-skills=3", "gethit-skill[815]=10..60"]',
      'text5 = ["^@d2r:AwakenedTier5", "Plain text"]',
    ].join('\n');
    const strings = new Map([
      ['AwakenedName', 'ÿc4Awakened'],
      ['AwakenedTier5', 'second line\nfirst line'],
      ['LichTip', 'Lich King tip'],
    ]);
    expect(readAscendancySources(toml, strings)).toEqual([
      { kind: 'ascendancy', name: 'Awakened', mods: [{ code: 'aura-hidden', param: '787', min: 1, max: 1 }], extra: { tier: 4 }, text: [] },
      {
        kind: 'ascendancy',
        name: 'Awakened',
        mods: [{ code: 'gethit-skill', param: '815', min: 10, max: 60 }],
        extra: { tier: 5 },
        text: [['first line', 'second line'], ['Plain text']],
      },
      {
        kind: 'ascendancy',
        name: 'Lich King',
        mods: [{ code: 'lich-king-bonus', param: null, min: 1, max: 1 }],
        text: [['Lich King tip']],
      },
    ]);
    expect(readAscendancySources(null, strings)).toEqual([]);
  });

  it('reads the Version 100 hireling rows as mercenary grants named as the Mercenaries page does', () => {
    const hireling = table(
      ['Hireling', 'Version', 'Difficulty', 'Level', 'HireDesc', 'Skill1', 'Level1', 'LvlPerLvl1', 'Skill2', 'Level2'],
      [
        {
          Hireling: 'Eastern Sorceror',
          Version: '100',
          Difficulty: '2',
          Level: '55',
          HireDesc: 'ltng',
          Skill1: 'Conduit Hireling',
          Level1: '15',
          LvlPerLvl1: '20',
        },
        {
          Hireling: 'Eastern Sorceror',
          Version: '0',
          Difficulty: '1',
          Level: '25',
          HireDesc: 'ltng',
          Skill1: 'Conduit Hireling',
          Level1: '5',
        },
      ]
    );
    expect(readMercenarySources(hireling)).toEqual([
      {
        kind: 'mercenary',
        name: 'Eastern Sorcerer',
        mods: [{ code: 'mercenary', param: 'Conduit Hireling', min: 15, max: 15 }],
        extra: { merc: { type: 'Lightning', difficulty: 'nightmare', perLevel: 20 } },
        merge: true,
      },
    ]);
  });

  it('reads the charstats skills every class row lists, without the plumbing ones', () => {
    const columns = ['class', ...Array.from({ length: 10 }, (_, i) => `Skill ${String(i + 1)}`)];
    const charstats = table(columns, [
      { class: 'Amazon', 'Skill 1': 'Throw', 'Skill 2': 'Kick', 'Skill 3': 'Move Only', 'Skill 4': 'Left Hand Throw' },
      { class: 'Expansion' },
      { class: 'Sorceress', 'Skill 1': 'Throw', 'Skill 2': 'Kick', 'Skill 3': 'Move Only' },
    ]);
    expect(readBasicSources(charstats, new Set(['Move Only']))).toEqual([
      {
        kind: 'basic',
        name: 'Every character',
        mods: [
          { code: 'basic', param: 'Throw', min: 1, max: 1 },
          { code: 'basic', param: 'Kick', min: 1, max: 1 },
        ],
      },
    ]);
  });

  it('reads the Mass Dig perk and the skill scrolls of the archaeology plugin', () => {
    const toml = [
      '[archaeology]',
      'enabled = true',
      '[mass_dig]',
      'enabled = true',
      'perk_stat = 989',
      'skill_id = 1566',
      'skill_level = 1',
      '[skill_scrolls]',
      'enabled = true',
      'scrolls = ["aa1,1567,1","aa2,1568,3"]',
    ].join('\n');
    expect(
      readArchaeologySources(
        toml,
        (stat) => (stat === 989 ? { title: 'Mass Dig', tree: 'Archaeologist' } : null),
        (code) => (code === 'aa1' ? { name: 'Alien Artefact', internalName: 'Alien Artefact 1', descKey: 'alienartefact1desc' } : null)
      )
    ).toEqual([
      { kind: 'perk', name: 'Mass Dig', detail: 'Archaeologist', mods: [{ code: 'oskill', param: '1566', min: 1, max: 1 }] },
      {
        kind: 'scroll',
        name: 'Alien Artefact',
        detail: 'Alien Artefact 1',
        descKey: 'alienartefact1desc',
        mods: [{ code: 'scroll', param: '1567', min: 1, max: 1 }],
      },
      { kind: 'scroll', name: 'aa2', mods: [{ code: 'scroll', param: '1568', min: 3, max: 3 }] },
    ]);
  });
});

describe('item notes', () => {
  const row = (name: string, notes: string) =>
    `<div class="dg-r"><div class="dg-c k"><div><b>${name}</b><br><a href="x">Base</a></div></div><div class="dg-c" data-label="Stats"><div>Level</div></div><div class="dg-c w" data-label="Properties"><div class="s">Props</div></div><div class="dg-c w" data-label="Notes">${notes === '' ? '' : `<div class="note">${notes}</div>`}</div></div>`;
  it('reads the notes column by item name', () => {
    const html = `<section class="dg dg-mid esr-uniq"><h2 class="dg-t">Mythical Unique Weapons</h2><div class="dg-h"><div>Name</div><div>Stats</div><div>Properties</div><div>Notes</div></div>${row('Buriza-Do Kyanon', 'Blizzard Cannon is a special attack.')}${row('Frostmourne', 'Can be obtained on killing The Lich King<br> Eternal Winter is a spell.')}${row('Empty', '')}</section>`;
    const notes = readItemNotes(html);
    expect([...notes.keys()]).toEqual(['Buriza-Do Kyanon', 'Frostmourne']);
    expect(notesAbout(notes.get('Frostmourne') ?? [], 'Eternal Winter')).toEqual(['Eternal Winter is a spell.']);
    expect(notesAbout(['*Something else'], 'Spectral Maim')).toEqual(['*Something else']);
  });
});
