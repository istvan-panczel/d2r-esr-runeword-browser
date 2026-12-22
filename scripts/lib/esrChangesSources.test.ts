import { describe, expect, it } from 'vitest';
import { diffSection, type ChangesFile } from './esrChanges.ts';
import { renderChanges } from './esrChangesRender.ts';
import {
  bundleThings,
  CHANGE_RULES,
  CHANGE_SECTIONS,
  dropUnprintedRunewordRows,
  pageRowCount,
  pageThings,
  type PagesDump,
} from './esrChangesSources.ts';

const affix = (rawText: string) => ({ rawText });

function dump(overrides: Partial<PagesDump> = {}): PagesDump {
  return {
    runewords: [],
    gemwords: [],
    uniqueWeapons: [],
    uniqueArmors: [],
    uniqueOthers: [],
    mythicals: [],
    gems: [],
    esrRunes: [],
    lodRunes: [],
    kanjiRunes: [],
    crystals: [],
    ascendancies: { ascendancies: [] },
    ...overrides,
  };
}

function runeword(name: string, variant: number, sockets: number, lines: string[], items = ['Weapon']) {
  return {
    name,
    variant,
    sockets,
    reqLevel: 60,
    ingredients: ['Death Rune', 'God Rune'],
    allowedItems: items,
    affixes: lines.map(affix),
  };
}

describe('pageThings', () => {
  it('counts the parsed rows (0 = the parsers do not read that markup)', () => {
    expect(pageRowCount(dump())).toBe(0);
    expect(pageRowCount(dump({ runewords: [runeword('Boar', 1, 2, [])] }))).toBe(1);
  });

  it('keys a unique by name and base code and detects a rename on the same base', () => {
    const unique = (name: string, properties: string[]) => ({
      name,
      baseItem: 'Nether Sword',
      baseItemCode: 'nsy',
      itemLevel: 60,
      reqLevel: 60,
      properties,
      isAncientCoupon: true,
    });
    const before = pageThings(dump({ uniqueWeapons: [unique('Master of Puppets', ['+1 to All Skills'])] }));
    const after = pageThings(dump({ uniqueWeapons: [unique('The Crimson Toll', ['+2 to All Skills'])] }));
    const diff = diffSection('unique-weapons', before['unique-weapons'], after['unique-weapons'], CHANGE_RULES);
    expect(diff.entries).toHaveLength(1);
    expect(diff.entries[0]).toMatchObject({
      status: 'renamed',
      name: 'The Crimson Toll',
      oldName: 'Master of Puppets',
      sub: 'Nether Sword · Ancient Coupon Unique',
    });
    expect(diff.entries[0].lines).toEqual([{ kind: 'changed', old: '+1 to All Skills', new: '+2 to All Skills' }]);
  });

  it('ignores the 3.4 rewordings and keeps the real change', () => {
    const unique = (properties: string[]) => ({
      name: 'Wall',
      baseItem: 'Tower Shield',
      baseItemCode: 'tow',
      itemLevel: 1,
      reqLevel: 1,
      properties,
    });
    const before = pageThings(
      dump({ uniqueArmors: [unique(['Physical Damage Resist: +10%', 'Melee Attacks and Base Smite Damage +50'])] })
    );
    const after = pageThings(dump({ uniqueArmors: [unique(['Physical Resist: +10%', 'Melee Swings and Base Smite Damage +60'])] }));
    const diff = diffSection('unique-armors', before['unique-armors'], after['unique-armors'], CHANGE_RULES);
    expect(diff.entries[0].lines).toEqual([
      { kind: 'changed', old: 'Melee Attacks and Base Smite Damage +50', new: 'Melee Swings and Base Smite Damage +60' },
    ]);
    expect(diff.collapsed.map((note) => [note.rule, note.count])).toEqual([['physical-resist', 1]]);
  });

  it('matches runeword rows by recipe, sockets and item types, whatever their variant number', () => {
    const twoHanded = ['Two-Handed Melee Weapon'];
    const before = pageThings(
      dump({ runewords: [runeword('Shinigami', 1, 2, ['+3 to All Skills'], twoHanded), runeword('Shinigami', 2, 2, ['+2 to All Skills'])] })
    );
    const after = pageThings(
      dump({ runewords: [runeword('Shinigami', 1, 2, ['+2 to All Skills']), runeword('Shinigami', 2, 2, ['+4 to All Skills'], twoHanded)] })
    );
    const diff = diffSection('runewords', before['runewords'], after['runewords'], CHANGE_RULES);
    expect(diff.entries).toHaveLength(1);
    expect(diff.entries[0].lines).toEqual([{ kind: 'changed', old: '+3 to All Skills', new: '+4 to All Skills' }]);
  });
});

describe('dropUnprintedRunewordRows', () => {
  const before = pageThings(
    dump({
      runewords: [
        runeword('Tourbillion', 1, 4, ['Bleed']),
        runeword('Tourbillion', 2, 5, ['Inner Sight']),
        runeword('Moonlight', 1, 3, ['+250 to Life']),
        runeword('Moonlight', 2, 4, ['+250 to Life']),
        runeword('Gone', 1, 2, ['x']),
      ],
    })
  )['runewords'];
  const after = pageThings(dump({ runewords: [runeword('Tourbillion', 1, 4, ['Bleed']), runeword('Moonlight', 1, 3, ['+250 to Life'])] }))[
    'runewords'
  ];
  const diff = diffSection('runewords', before, after, CHANGE_RULES);
  const txt = {
    runewords: [
      { name: 'Tourbillion', rows: [4, 5].map((sockets) => ({ sockets, jewels: sockets - 4, text: [] })) },
      { name: 'Moonlight', rows: [3, 4].map((sockets) => ({ sockets, jewels: sockets - 3, text: [] })) },
    ],
  };

  it('keeps a runeword the page and the game files both dropped as removed', () => {
    const result = dropUnprintedRunewordRows(diff, 'runewords', before, after, txt);
    expect(result.entries.map((entry) => [entry.name, entry.status])).toEqual([['Gone', 'removed']]);
  });

  it('turns rows the game files still have into one note, naming the rows that read differently', () => {
    const note = dropUnprintedRunewordRows(diff, 'runewords', before, after, txt).collapsed.at(-1);
    expect(note).toMatchObject({ rule: 'unprinted-rows', count: 2 });
    expect(note?.text).toContain('2 rows of 2 runewords (Tourbillion, Moonlight)');
    expect(note?.text).toContain('Rows whose bonuses differed from the row still printed: Tourbillion (5 sockets).');
  });

  it('changes nothing without the game files', () => {
    expect(dropUnprintedRunewordRows(diff, 'runewords', before, after, null)).toBe(diff);
  });
});

describe('bundleThings', () => {
  it('leaves out the sections whose bundle is missing', () => {
    expect(Object.keys(bundleThings({ sets: { sets: [] } }, () => []))).toEqual(['sets']);
  });

  it('reads a skill with its tree place, synergies and per-level lines once', () => {
    const things = bundleThings(
      {
        skills: { classes: [{ name: 'Amazon', tabs: [{ name: 'Javelin and Spear', skills: [{ id: 'Fend', row: 3, col: 1 }] }] }] },
        skilldetails: {
          skills: [
            {
              id: 'Fend',
              name: 'Fend',
              cls: 'ama',
              reqLevel: 12,
              maxLevel: 20,
              description: ['Attacks all', 'adjacent targets'],
              synergies: [{ name: 'Spearstorm', text: '+15% Attack Rating per Level' }],
              mana: [5, 0.5],
            },
            { id: 'Energy Shield Aura', name: 'Energy Shield', cls: null, description: [] },
          ],
        },
      },
      (id) => (id === 'Fend' ? ['Damage: +10 | +100%', 'Spearstorm: +15% Attack Rating per Level', 'Fend Receives Bonuses From:'] : [])
    );
    expect(things['class-skills']).toEqual([
      expect.objectContaining({
        key: 'Fend',
        sub: 'Amazon · Javelin and Spear',
        facts: [
          ['Required level', '12'],
          ['Tree position', 'row 3, column 1'],
          ['Maximum hard points', '20'],
          ['Mana cost', '5 at level 1, +0.5 per level'],
        ],
        parts: [
          { label: 'Description', lines: ['Attacks all adjacent targets'] },
          { label: 'Receives bonuses from', lines: ['Spearstorm: +15% Attack Rating per Level'] },
          { label: 'Values at skill level 1 | 10 | 20 | 30', lines: ['Damage: +10 | +100%'] },
        ],
      }),
    ]);
    expect(things['item-skills']?.[0]).toMatchObject({ name: 'Energy Shield', sub: 'Item skill · Energy Shield Aura' });
  });

  it('groups affix tiers under their name and kind, with item type names', () => {
    const row = (kind: string, rare: boolean) => ({
      kind,
      name: 'of Speed',
      lvl: 51,
      maxLvl: 0,
      reqLvl: 43,
      freq: 20,
      rare,
      itypes: ['boot'],
      etypes: [],
      text: ['+40% Faster Run/Walk'],
    });
    const things = bundleThings(
      { affixes: { affixes: [row('s', false), row('s', true), row('p', true)] }, types: { types: [{ code: 'boot', name: 'Boots' }] } },
      () => []
    );
    expect(things['affixes']?.map((item) => [item.key, item.sub, item.parts[0].lines.length])).toEqual([
      ['s|of Speed', 'Magic suffix', 2],
      ['p|of Speed', 'Magic prefix', 1],
    ]);
    expect(things['affixes']?.[0].parts[0].lines[0]).toBe(
      '+40% Faster Run/Walk — item level 51+, required level 43, on Boots, frequency 20, magic items only'
    );
  });

  it('lists a cube family by its groups and by its recipe shapes, quantities left out', () => {
    const things = bundleThings(
      {
        cube: {
          sections: [{ id: 'rings', label: 'Rings / Amulets' }],
          families: [{ id: 'orb', label: 'Rerolling Orb', section: 'rings' }],
          groups: [{ id: 0, family: 'orb', label: 'Points', rowCount: 30, conditions: ['Needs a perk'] }],
          rows: [
            { family: 'orb', group: 0, inputs: ['Rerolling Orb', '2× Magic Grand Charm'], output: 'The same Rerolling Orb (+3 Points)' },
            { family: 'orb', group: 0, inputs: ['Rerolling Orb', '3× Magic Grand Charm'], output: 'The same Rerolling Orb (+4 Points)' },
          ],
        },
      },
      () => []
    );
    expect(things['cube']).toEqual([
      {
        key: 'orb',
        name: 'Rerolling Orb',
        sub: 'Rings / Amulets',
        parts: [
          { label: 'Recipe groups', lines: ['Points (Needs a perk): 30 recipes'] },
          {
            label: 'Recipes (quantities left out)',
            lines: ['Rerolling Orb + Magic Grand Charm → The same Rerolling Orb (+# Points)'],
          },
        ],
      },
    ]);
  });
});

describe('renderChanges', () => {
  const file: ChangesFile = {
    from: '3.3.04',
    to: '3.4',
    inputs: { esrFrom: 'a', esrTo: 'b', appRef: 'HEAD', skipped: { mercenaries: 'mercenaries.json is missing.' } },
    title: 'ESR 3.4 – Item & Skill Changes',
    source: 'Compared 3.3.04 vs 3.4.',
    note: 'Nothing was tested in game.',
    sections: CHANGE_SECTIONS.filter((section) => ['mythicals', 'sets', 'mercenaries'].includes(section.id)),
    entries: [
      {
        id: 'mythicals/Aegis',
        section: 'mythicals',
        name: 'Aegis',
        sub: 'Ring',
        status: 'new',
        lines: [
          { kind: 'added', text: '+(1 to 3) to All Skills' },
          { kind: 'changed', label: 'Required level', old: '80', new: '90' },
          { kind: 'removed', text: 'Life <1>', part: 'Special' },
        ],
        verdict: 'new',
        summary: 'A new mythical ring.',
      },
    ],
    collapsed: [{ rule: 'physical-resist', section: 'sets', count: 3, text: '3 lines reworded.' }],
    noChanges: { sets: 'No set item changed.' },
    other: [{ title: 'Forging', text: 'Runewords can no longer be forged.' }],
  };
  const html = renderChanges(file);

  it('prints the cover counts, the table and the tail sections', () => {
    expect(html).toContain('<title>ESR 3.4 – Item &amp; Skill Changes</title>');
    expect(html).toContain('<b>1</b> changes in <b>1</b> sections');
    expect(html).toContain('<tr><td>Mythical uniques</td><td>1</td><td><span class="b b-new">NEW</span>&nbsp;1</td></tr>');
    expect(html).toContain('<tr><td>Mercenaries</td><td>–</td><td><span class="muted">not compared</span></td></tr>');
    expect(html).toContain('<li><b>Set items:</b> No set item changed.</li>');
    expect(html).toContain('<li><b>Mercenaries:</b> Not compared: mercenaries.json is missing.</li>');
    expect(html).toContain('<li><b>Set items:</b> 3 lines reworded.</li>');
    expect(html).toContain('<li><b>Forging:</b> Runewords can no longer be forged.</li>');
  });

  it('prints the lines by kind, with labels, part headings and escaped text', () => {
    expect(html).toContain('<div class="l"><span class="mk add">+</span>+(1 to 3) to All Skills</div>');
    expect(html).toContain(
      '<span class="lab">Required level:</span> <span class="old">80</span> <span class="arr">→</span> <span class="new">90</span>'
    );
    expect(html).toContain('<div class="pt">Special</div><div class="l"><span class="mk rem">−</span>Life &lt;1&gt;</div>');
  });
});
